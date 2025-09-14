// Game variables
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');

// Player center coordinates (for boss fight collision detection)
let playerCenterX = 0;
let playerCenterY = 0;

// Load sound effects
const soundSplat = new Audio('sounds/splat.mp3'); // kept for preload only
const soundMmm = new Audio('sounds/Mmm.mp3');     // kept for preload only
const soundRetch = new Audio('sounds/retch.mp3'); // kept for preload only
const soundFlying = new Audio('sounds/flying.mp3'); // kept for preload only
// Play the flying voice clip only once on activation (no looping)
soundFlying.loop = false;

const soundTankShot = new Audio('sounds/fire_breath.mp3'); // kept for preload only
const soundExplosion = new Audio('sounds/explosion.mp3'); // kept for preload only
const soundFallingBomb = new Audio('sounds/falling_bomb.mp3'); // kept for preload only
const soundHealthPill = new Audio('sounds/pills.mp3'); // kept for preload only

// Game audio
let backgroundMusic = new Audio('sounds/background_music.mp3'); // HTMLAudio present but NOT primary
backgroundMusic.loop = true;
backgroundMusic.volume = 0.5; // Set volume to 50%
backgroundMusic.preload = 'auto';

// Add event listeners to detect audio loading issues
backgroundMusic.addEventListener('error', (e) => {
    console.error('Background music error:', e);
});

async function _loadMusicBuffers() {
    const ctx = _ensureWaCtx();
    if (!ctx) return;
    const loadOne = async (url) => {
        const res = await fetch(url);
        const arr = await res.arrayBuffer();
        return await ctx.decodeAudioData(arr);
    };
    if (!_bgmBuffer) { try { _bgmBuffer = await loadOne('sounds/background_music.mp3'); } catch {} }
    if (!_introBuffer) { try { _introBuffer = await loadOne('sounds/intro_theme.mp3'); } catch {} }
}

function startBgmMusic() {
    try {
        const ctx = _ensureWaCtx();
        if (!ctx) return false;
        if (!_bgmBuffer) return false;
        if (_bgmSource) return true; // already playing
        if (ctx.state === 'suspended') { ctx.resume().catch(()=>{}); }
        _bgmSource = ctx.createBufferSource();
        _bgmSource.buffer = _bgmBuffer;
        _bgmSource.loop = true;
        // Explicit loop points help some Android devices keep looping seamlessly
        try { _bgmSource.loopStart = 0; _bgmSource.loopEnd = _bgmBuffer.duration; } catch {}
        _bgmSource.connect(_bgmGain);
        // If a buggy engine ends a looping source, recreate it
        _bgmSource.onended = () => {
            try {
                if (gameState === 'playing' && !gameOver) {
                    _bgmSource = null;
                    startBgmMusic();
                }
            } catch {}
        };
        _bgmSource.start(0);
        return true;
    } catch { return false; }
}

function stopBgmMusic() {
    try { if (_bgmSource) { _bgmSource.stop(); _bgmSource.disconnect(); _bgmSource = null; } } catch {}
}

function startIntroMusic() {
    try {
        const ctx = _ensureWaCtx();
        if (!ctx) return false;
        if (!_introBuffer) return false;
        if (_introSource) return true;
        if (ctx.state === 'suspended') { ctx.resume().catch(()=>{}); }
        _introSource = ctx.createBufferSource();
        _introSource.buffer = _introBuffer;
        _introSource.loop = true;
        // Explicit loop points for intro theme
        try { _introSource.loopStart = 0; _introSource.loopEnd = _introBuffer.duration; } catch {}
        _introSource.connect(_introGain);
        _introSource.onended = () => {
            try {
                if (gameState === 'intro') {
                    _introSource = null;
                    startIntroMusic();
                }
            } catch {}
        };
        _introSource.start(0);
        return true;
    } catch { return false; }
}

function stopIntroMusic() {
    try { if (_introSource) { _introSource.stop(); _introSource.disconnect(); _introSource = null; } } catch {}
}
// WebAudio watchdog to ensure music sources are running
setInterval(() => {
    try {
        const ctx = _ensureWaCtx();
        if (ctx && ctx.state === 'suspended') { ctx.resume().catch(()=>{}); }
        if (gameState === 'intro') {
            if (!_introSource) { _loadMusicBuffers().then(()=>startIntroMusic()).catch(()=>{}); }
        } else if (gameState === 'playing' && !gameOver) {
            if (!_bgmSource) { _loadMusicBuffers().then(()=>startBgmMusic()).catch(()=>{}); }
        }
    } catch {}
}, 1500);

// In case some platforms ignore loop, restart when ended if still in gameplay
// --- WebAudio for reliable audio (SFX + Music) ---
let _waCtx = null;
let _sfxGain = null;
const _sfxBuffers = {
    fallingBomb: null,
    explosion: null,
    splat: null,
    mmm: null,
    retch: null,
    flying: null,
    fire: null,
    pills: null,
};
// Music nodes
let _musicGain = null; // master music gain
let _bgmGain = null;
let _introGain = null;
let _bgmBuffer = null;
let _introBuffer = null;
let _bgmSource = null;
let _introSource = null;

function _ensureWaCtx() {
    if (_waCtx) return _waCtx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
        _waCtx = new AC({ latencyHint: 'interactive' });
    } catch { _waCtx = new AC(); }
    _sfxGain = _waCtx.createGain();
    _sfxGain.gain.value = 1.0;
    // Music gains
    _musicGain = _waCtx.createGain();
    _musicGain.gain.value = 0.5;
    _bgmGain = _waCtx.createGain();
    _introGain = _waCtx.createGain();
    _bgmGain.gain.value = 1.0;
    _introGain.gain.value = 1.0;
    // Wire graph: music -> destination; sfx -> destination
    _bgmGain.connect(_musicGain);
    _introGain.connect(_musicGain);
    _musicGain.connect(_waCtx.destination);
    _sfxGain.connect(_waCtx.destination);
    return _waCtx;
}

// Keep the AudioContext alive with a near-silent constant source (prevents auto-suspend on some devices)
let _keepAliveSrc = null;
let _keepAliveGain = null;
function startAudioKeepAlive() {
    try {
        const ctx = _ensureWaCtx();
        if (!ctx) return;
        if (_keepAliveSrc) return; // already running
        const cs = new (ctx.createConstantSource || ctx.createOscillator).call(ctx);
        _keepAliveGain = ctx.createGain();
        _keepAliveGain.gain.value = 0.0001; // inaudible but keeps graph active
        // For ConstantSource compatibility fallback
        if (cs.offset) { try { cs.offset.value = 0; } catch {} }
        cs.connect(_keepAliveGain);
        _keepAliveGain.connect(ctx.destination);
        if (cs.start) cs.start(0);
        _keepAliveSrc = cs;
    } catch {}
}

async function _loadSfxBuffers() {
    const ctx = _ensureWaCtx();
    if (!ctx) return;
    const loadOne = async (url) => {
        const res = await fetch(url);
        const arr = await res.arrayBuffer();
        return await ctx.decodeAudioData(arr);
    };
    if (!_sfxBuffers.fallingBomb) { try { _sfxBuffers.fallingBomb = await loadOne('sounds/falling_bomb.mp3'); } catch {} }
    if (!_sfxBuffers.explosion) { try { _sfxBuffers.explosion = await loadOne('sounds/explosion.mp3'); } catch {} }
    if (!_sfxBuffers.splat) { try { _sfxBuffers.splat = await loadOne('sounds/splat.mp3'); } catch {} }
    if (!_sfxBuffers.mmm) { try { _sfxBuffers.mmm = await loadOne('sounds/Mmm.mp3'); } catch {} }
    if (!_sfxBuffers.retch) { try { _sfxBuffers.retch = await loadOne('sounds/retch.mp3'); } catch {} }
    if (!_sfxBuffers.flying) { try { _sfxBuffers.flying = await loadOne('sounds/flying.mp3'); } catch {} }
    if (!_sfxBuffers.fire) { try { _sfxBuffers.fire = await loadOne('sounds/fire_breath.mp3'); } catch {} }
    if (!_sfxBuffers.pills) { try { _sfxBuffers.pills = await loadOne('sounds/pills.mp3'); } catch {} }
}

function playSfx(name, volume = 1.0) {
    try {
        const ctx = _ensureWaCtx();
        if (ctx && _sfxBuffers[name]) {
            if (ctx.state === 'suspended') { ctx.resume().catch(()=>{}); }
            const src = ctx.createBufferSource();
            src.buffer = _sfxBuffers[name];
            const g = ctx.createGain();
            g.gain.value = volume;
            src.connect(g);
            g.connect(_sfxGain);
            src.start(0);
            return;
        }
        // If buffer missing, lazy-load and play once decoded
        if (ctx && !_sfxBuffers[name] && !_sfxLoading[name]) {
            const urlMap = {
                fallingBomb: 'sounds/falling_bomb.mp3',
                explosion: 'sounds/explosion.mp3',
                splat: 'sounds/splat.mp3',
                mmm: 'sounds/Mmm.mp3',
                retch: 'sounds/retch.mp3',
                flying: 'sounds/flying.mp3',
                fire: 'sounds/fire_breath.mp3',
                pills: 'sounds/pills.mp3',
            };
            const url = urlMap[name];
            if (url) {
                _sfxLoading[name] = true;
                fetch(url).then(r=>r.arrayBuffer()).then(ab=>ctx.decodeAudioData(ab)).then(buf=>{
                    _sfxBuffers[name] = buf;
                    _sfxLoading[name] = false;
                    try { playSfx(name, volume); } catch {}
                }).catch(()=>{ _sfxLoading[name] = false; });
            }
        }
    } catch {}
    // No fallback to HTMLAudio to avoid interrupting music on Android WebView
}
 
// Improve resilience: if playback stalls or pauses unexpectedly, try to resume
['timeupdate','stalled','suspend','waiting','pause'].forEach(evt => {
    backgroundMusic.addEventListener(evt, () => {
        try {
            // If WebAudio BGM is active, do not try to resume HTMLAudio
            if (typeof _bgmSource !== 'undefined' && _bgmSource) return;
            // If in gameplay and audio is paused without us explicitly pausing, resume
            if (gameState === 'playing' && !gameOver && backgroundMusic.paused) {
                const p = backgroundMusic.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            }
        } catch {}
    });
});
// Periodic watchdog to ensure background music keeps playing on mobile
setInterval(() => {
    try {
        if (gameState === 'playing' && !gameOver) {
            // Skip HTMLAudio resume if WebAudio BGM is active
            if (typeof _bgmSource !== 'undefined' && _bgmSource) return;
            if (backgroundMusic.paused) {
                const p = backgroundMusic.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            }
        }
    } catch {}
}, 2000);

// Stall detector: if time isn't advancing while not paused, restart track
let _bgLastTime = 0;
let _bgStallTicks = 0;
setInterval(() => {
    try {
        if (gameState === 'playing' && !gameOver) {
            // Skip stall detection if WebAudio BGM is active
            if (typeof _bgmSource !== 'undefined' && _bgmSource) return;
            const ct = backgroundMusic.currentTime || 0;
            if (!backgroundMusic.paused) {
                if (Math.abs(ct - _bgLastTime) < 0.05) {
                    _bgStallTicks++;
                } else {
                    _bgStallTicks = 0;
                }
                // If stuck for ~3 seconds (2 intervals of 1.5s), restart
                if (_bgStallTicks >= 2) {
                    try {
                        backgroundMusic.pause();
                        backgroundMusic.currentTime = 0;
                        const p = backgroundMusic.play();
                        if (p && typeof p.catch === 'function') p.catch(() => {});
                    } catch {}
                    _bgStallTicks = 0;
                }
            } else {
                _bgStallTicks = 0;
            }
            _bgLastTime = ct;
        } else {
            _bgStallTicks = 0;
        }
    } catch {}
}, 1500);

// Mobile audio unlock: prime SFX without interrupting currently playing music
function unlockAudioOnce() {
    const audios = [
        // Music first so we can detect if already playing and avoid pausing it
        introThemeMusic, backgroundMusic,
        // SFX to prime
        soundSplat, soundMmm, soundRetch, soundFlying,
        soundLeaderboard, soundTankShot, soundExplosion, soundFallingBomb, soundHealthPill
    ].filter(Boolean);

    audios.forEach(a => {
        try {
            const wasPlaying = !a.paused && !a.ended && a.currentTime > 0;
            if (wasPlaying) {
                // Don't touch tracks that are already playing (e.g., intro music)
                a.muted = false;
                return;
            }
            const t = a.currentTime;
            a.muted = true; // prime silently
            const p = a.play();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    a.pause();
                    a.muted = false;
                    a.currentTime = t;
                }).catch(() => { a.muted = false; });
            } else {
                a.pause();
                a.muted = false;
                a.currentTime = t;
            }
        } catch {}
    });
}
window.addEventListener('pointerdown', unlockAudioOnce, { once: true, passive: true });
// Also prime WebAudio SFX buffers on first interaction
window.addEventListener('pointerdown', () => { try { if (_ensureWaCtx() && _waCtx.state === 'suspended') { _waCtx.resume(); } startAudioKeepAlive(); _loadSfxBuffers(); } catch {} }, { once: true, passive: true });
// On first interaction, load music buffers and start appropriate WebAudio music
window.addEventListener('pointerdown', () => {
    try {
        _loadMusicBuffers().then(() => {
            if (gameState === 'intro') {
                startIntroMusic();
            } else if (gameState === 'playing' && !gameOver) {
                startBgmMusic();
            }
        });
    } catch {}
}, { once: true, passive: true });
// We will use HTMLAudio for music; no need to start WebAudio music on first tap

backgroundMusic.addEventListener('canplaythrough', () => {
    console.log('Background music loaded and ready to play');
});

// Intro theme music (HTMLAudio primary)
let introThemeMusic = new Audio('sounds/intro_theme.mp3');
introThemeMusic.loop = true;
introThemeMusic.volume = 0.5; // Set volume to 50%
introThemeMusic.preload = 'auto';

// Guard restart for intro theme if loop is ignored
introThemeMusic.addEventListener('ended', () => {
    if (gameState === 'intro') {
        try { introThemeMusic.currentTime = 0; introThemeMusic.play(); } catch {}
    }
});
// Guard against stalling near the end on some devices
introThemeMusic.addEventListener('timeupdate', () => {
    try {
        if (introThemeMusic.duration && introThemeMusic.currentTime > introThemeMusic.duration - 0.25) {
            if (gameState === 'intro') {
                introThemeMusic.currentTime = 0;
                introThemeMusic.play();
            }
        }
    } catch {}
});

// Function to ensure music plays (handles autoplay restrictions)
function playBackgroundMusic() {
    // Prefer WebAudio BGM
    try { startBgmMusic(); } catch {}
    // Ensure HTMLAudio fallback is not competing
    try { backgroundMusic.pause(); } catch {}
}

// Function to play intro theme music
function playIntroThemeMusic() {
    // Prefer WebAudio Intro
    try { startIntroMusic(); } catch {}
    // Ensure HTMLAudio fallback is not competing
    try { introThemeMusic.pause(); } catch {}
}

// Function to fade out audio
function fadeOutAudio(audio, duration = 1000, callback) {
    const originalVolume = audio.volume;
    const volumeStep = originalVolume / (duration / 50); // Update every 50ms
    
    const fadeInterval = setInterval(() => {
        if (audio.volume > volumeStep) {
            audio.volume -= volumeStep;
        } else {
            audio.volume = 0;
            clearInterval(fadeInterval);
            audio.pause();
            audio.volume = originalVolume; // Reset volume for future use
            if (callback) callback();
        }
    }, 50);
    
    return fadeInterval;
}

// Set canvas to fixed logical 800x600; CSS scales to fit the container
const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 600;
function initCanvasLogical() {
    canvas.width = LOGICAL_WIDTH;
    canvas.height = LOGICAL_HEIGHT;
}
initCanvasLogical();

// Game state
let score = 0;
let health = 100; // Health points (0-100)
let level = 1;
let fruitsCaught = 0;
let fruitsToNextLevel = 1;
let consecutiveCatches = 0;
let maxFruitsOnScreen = 2;
let gameOver = false;
let gameJustEnded = false;
let gameState = "intro"; // Start with intro screen instead of playing
let showMessage = false;
let message = "";
let messageTimer = 0;
let explosions = [];
let splats = [];
let microbeChance = 0.15; // Chance of spawning a microbe instead of a fruit
let balloonBounces = 0;
let maxBalloons = 2; // Maximum number of balloons on screen at once
let achievements = []; // Array to store unlocked achievements

// Game over tap-to-restart handler reference
let gameOverTapListener = null;

// Attach tap-to-restart on game over (disabled when entering initials)
function attachGameOverTap() {
    if (gameOverTapListener) return;
    gameOverTapListener = (e) => {
        if (gameOver) {
            e.preventDefault();
            resetGame();
        }
    };
    try {
        canvas.addEventListener('pointerdown', gameOverTapListener, { passive: false });
        canvas.addEventListener('touchstart', gameOverTapListener, { passive: false });
    } catch {}
}

function detachGameOverTap() {
    if (!gameOverTapListener) return;
    try {
        canvas.removeEventListener('pointerdown', gameOverTapListener);
        canvas.removeEventListener('touchstart', gameOverTapListener);
    } catch {}
    gameOverTapListener = null;
}

// Intro screen variables
let introTimer = 0;
let introFruits = [];
let introParticles = [];
let titleScale = 0;
let titleRotation = 0;
let subtitleOpacity = 0;
let instructionsOpacity = 0;
let boozyIntroX = canvas.width / 2; // Start in the center of the screen
let boozyIntroY = canvas.height / 2 + 50; // Position vertically in the middle
let boozyIntroScale = 0;
let boozyIntroRotation = 0;
let introFruitTimer = 0;

let showAchievement = false;
let achievementTimer = 0;
let tankWarning = false;
let tankWarningTimer = 0;
let shells = []; // Array to store tank shells

// Powerup announcement state
let showPowerupAnnouncement = false;
let powerupAnnouncementText = '';
let powerupAnnouncementTimer = 0;
const POWERUP_ANNOUNCEMENT_DURATION = 120; // 2 seconds at 60fps
const POWERUP_DURATION = 1200; // 20 seconds at 60fps (doubled from 600)

// Achievement definitions
const achievementsList = [
    {
        id: 'first_catch',
        title: 'First Catch!',
        description: 'Catch your first fruit',
        emoji: '🍎',
        unlocked: false,
        condition: () => score >= 10
    },
    {
        id: 'level_up',
        title: 'Level Up!',
        description: 'Reach level 2',
        emoji: '🚀',
        unlocked: false,
        condition: () => level >= 2
    },
    {
        id: 'fruit_master',
        title: 'Fruit Master',
        description: 'Catch 50 fruits',
        emoji: '🍎',
        unlocked: false,
        condition: () => score >= 50
    },
    {
        id: 'bomb_survivor',
        title: 'Bomb Survivor',
        description: 'Survive a bomb explosion',
        emoji: '💥',
        unlocked: false,
        // This will be triggered manually when a bomb explodes near the player
    },
    {
        id: 'powerup_collector',
        title: 'Powerup Collector',
        description: 'Collect all types of powerups',
        emoji: '🎁',
        unlocked: false,
        // This will be triggered manually when all powerups are collected
    },
    {
        id: 'tank_dodger',
        title: 'Tank Dodger',
        description: 'Dodge 3 tank shells in one level',
        emoji: '🚀',
        unlocked: false,
        // This will be triggered manually when player dodges 3 shells
    },
    {
        id: 'high_scorer',
        title: 'High Scorer',
        description: 'Get a score of 200 or more',
        emoji: '🏆',
        unlocked: false,
        condition: () => score >= 200
    }
];

// Track shell dodges for achievement
let shellsDodged = 0;
let powerupsCollected = new Set();

// Game over image
const gameOverImage = new Image();
gameOverImage.src = 'boozy.jpg';

// Background image
const backgroundImage = new Image();
backgroundImage.src = 'images/background.jpg';

// Plane image
const planeImage = new Image();
planeImage.src = 'images/gyrocopter.png';

// Boozy cart images
const boozyCartImage = new Image();
boozyCartImage.src = 'images/boozy_cart.png';
const boozyBigCartImage = new Image();
boozyBigCartImage.src = 'images/boozy_bigcart.png';

// Tank image
const tankImage = new Image();
tankImage.src = 'images/dragon.png';

// Tank and shell state
const tank = {
    x: 0,
    y: canvas.height - 100,
    width: 150, // Increased by 50%
    height: 150, // Increased by 50%
    speed: 2,
    direction: 1,
    active: false,
    cooldown: 0,
    nextSpawnTime: 300 // Initial delay before first tank
};

// Second tank that appears at level 10
const tank2 = {
    x: 0,
    y: canvas.height - 100,
    width: 150,
    height: 150,
    speed: 2,
    direction: -1, // Start from opposite direction
    active: false,
    cooldown: 0,
    nextSpawnTime: 450 // Different initial delay for variety
};

// Plane and bomb state
let plane = {
    x: -100,
    y: 50,
    width: 208,  // 160 * 1.3 = 208
    height: 104,  // 80 * 1.3 = 104
    speed: 2,
    direction: 1,
    active: false,
    cooldown: 0,
    nextSpawnTime: 300, // Initial delay before first plane
    hasDroppedBombs: false // Flag to track if plane has dropped bombs
};

let bombs = [];

// Powerup state
let activePowerups = {
    speed: false,
    bigBasket: false,
    fly: false,        // New powerup: allows player to fly
    net: false,        // New powerup: adds a net under player
    slowFruit: false,  // New powerup: makes fruit fall slower
    healthPill: false  // New powerup: gives player extra health
};
let powerupTimers = {
    speed: 0,
    bigBasket: 0,
    fly: 0,        // Timer for fly powerup
    net: 0,        // Timer for net powerup
    slowFruit: 0,  // Timer for slow fruit powerup
    healthPill: 0  // Timer for health pill powerup
};

// Balloon properties (converted to an array for multiple balloons)
const balloons = [];

// Balloon template
const balloonTemplate = {
    radius: 25,
    color: '#FF1493',
    speedX: 1,
    speedY: -0.5, // Start with slight upward movement
    gravity: 0.005, // Further reduced gravity for even slower movement
    bounceVelocity: -2.5, // Adjusted bounce velocity
    active: true,
    floatTimer: 0, // Timer for random floating movement
    floatInterval: 60 // Change direction roughly every second at 60fps
};

// Player (Boozy with cart) properties
const player = {
    x: canvas.width / 2 - 60, // Adjusted for larger size
    y: canvas.height - 160,   // Adjusted for larger size
    width: 120,               // Doubled from 60
    height: 160,              // Doubled from 80
    speed: 3.2,               // Reduced by 20% from 4
    originalSpeed: 3.2,       // Reduced by 20% from 4
    dx: 0,
    friction: 0.9,
    basketWidth: 160,         // Doubled from 80
    basketHeight: 40,         // Doubled from 20
    waving: false,
    waveTimer: 0,
    isJumping: false,
    jumpVelocity: 0,
    jumpSpeed: -6.14,         // Increased by 20% from -5.12 for higher jumps
    jumpGravity: 0.2,         // Kept the same to maintain jump arc
    canJump: true,
    jumpCooldown: 0
};

// Fruits array
const fruits = [];
const fruitTypes = [
    { name: 'Red Apple', emoji: '🍎', color: '#FF0000', points: 10, size: 27, speedFactor: 1.0 },
    { name: 'Green Apple', emoji: '🍏', color: '#8CC63F', points: 15, size: 27, speedFactor: 1.0 },
    { name: 'Orange', emoji: '🍊', color: '#FFA500', points: 15, size: 27, speedFactor: 1.1 },
    { name: 'Banana', emoji: '🍌', color: '#FFE135', points: 20, size: 30, speedFactor: 0.9 },
    { name: 'Grapes', emoji: '🍇', color: '#6B2E5F', points: 25, size: 27, speedFactor: 1.2 },
    { name: 'Watermelon', emoji: '🍉', color: '#008000', points: 30, size: 34, speedFactor: 1.5 },
    { name: 'Blueberry', emoji: '🫐', color: '#4F86F7', points: 35, size: 23, speedFactor: 1.3 },
    { name: 'Strawberry', emoji: '🍓', color: '#FF3131', points: 25, size: 27, speedFactor: 1.1 },
    { name: 'Pineapple', emoji: '🍍', color: '#FFD700', points: 40, size: 30, speedFactor: 0.8 },
    { name: 'Cherry', emoji: '🍒', color: '#B22222', points: 45, size: 23, speedFactor: 1.4 },
    { name: 'Microbe', emoji: '🦠', color: '#000000', points: -10, size: 20, speedFactor: 1.2 }
];

// Splats array for fruit splat effects
let splatEmojis = ['💥', '🔥', '💦', '🌪️', '💨', '🌫️', '🌬️', '💧'];

// Function to get a random splat emoji
function getRandomSplatEmoji() {
    return splatEmojis[Math.floor(Math.random() * splatEmojis.length)];
}

// Function to get a flattened version of the fruit emoji
function getFlattenedFruitEmoji(fruitName) {
    // For microbe, use a special splat
    if (fruitName === 'Microbe') {
        return '💀';
    }
    
    // For regular fruits, use a color-matched splat
    switch(fruitName) {
        case 'Red Apple':
            return '🍎';
        case 'Green Apple':
            return '🍏';
        case 'Orange':
            return '🍊';
        case 'Banana':
            return '🍌';
        case 'Grapes':
            return '🍇';
        case 'Watermelon':
            return '🍉';
        case 'Blueberry':
            return '🫐';
        case 'Strawberry':
            return '🍓';
        case 'Pineapple':
            return '🍍';
        case 'Cherry':
            return '🍒';
        default:
            return '🍎';
    }
}

// Powerups array
const powerups = [];
const powerupTypes = [
    { color: '#FF69B4', name: 'healthPill', effect: 'healthPill', symbol: '💊' },
    { color: '#FF0000', name: 'rocket', effect: 'speed', symbol: '🚀' },
    { color: '#0000FF', name: 'bigBasket', effect: 'bigBasket', symbol: '🧺' },
    { color: '#9932CC', name: 'wings', effect: 'fly', symbol: '🦋' },       // Flying powerup
    { color: '#32CD32', name: 'net', effect: 'net', symbol: '🌐' },         // Net powerup
    { color: '#FFD700', name: 'slowTime', effect: 'slowFruit', symbol: '⏱️' }  // Slow fruit powerup
];

// Celebration messages
const celebrations = [
    "Good job!",
    "I'm the man!",
    "Awesome!",
    "Keep it up!",
    "Fantastic!",
    "You rock!",
    "Amazing!",
    "Superb!",
    "Excellent!"
];

// Controls
let rightPressed = false;
let leftPressed = false;
let upPressed = false;    // For flying powerup
let downPressed = false;  // For flying powerup

// Mobile controls wiring (touch/pointer)
function setupMobileControls() {
    const controlsEl = document.getElementById('mobileControls');
    if (!controlsEl) return;

    // Show controls if touch-capable (we keep hidden by CSS by default; keep logic harmless)
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    controlsEl.style.display = isTouch ? controlsEl.style.display : 'none';
    controlsEl.setAttribute('aria-hidden', isTouch ? 'false' : 'true');

    // Toggle body class and set CSS var for controls height to avoid overlap
    document.body.classList.toggle('has-controls', isTouch);
    const updateControlsHeight = () => {
        const rect = controlsEl.getBoundingClientRect();
        document.documentElement.style.setProperty('--controls-h', `${Math.round(rect.height)}px`);
    };
    // Set initially and on resize/frame to catch layout
    requestAnimationFrame(updateControlsHeight);
    window.addEventListener('resize', updateControlsHeight);

    // Gesture controls on canvas (half-screen move, double-tap to jump, fly up/down by vertical half)
    let lastTapTime = 0;
    let pointerActive = false;
    const getCanvasPoint = (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
        const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
        return { x, y, rect };
    };

    const updateDirectionalPress = (pt) => {
        const isLeft = pt.x < pt.rect.width / 2;
        leftPressed = isLeft;
        rightPressed = !isLeft;
        // Fly power-up vertical control
        if (activePowerups.fly) {
            const isTop = pt.y < pt.rect.height / 2;
            upPressed = isTop;
            downPressed = !isTop;
        }
    };

    const onPointerDown = (e) => {
        e.preventDefault();
        pointerActive = true;
        const now = Date.now();
        const pt = getCanvasPoint(e);
        // Double-tap detection for jump
        if (now - lastTapTime < 300) {
            if (!player.isJumping && !activePowerups.fly && player.canJump) {
                player.isJumping = true;
                player.jumpVelocity = player.jumpSpeed;
                player.canJump = false;
                player.jumpCooldown = 15;
            }
        }
        lastTapTime = now;
        updateDirectionalPress(pt);
    };

    const onPointerMove = (e) => {
        if (!pointerActive) return;
        const pt = getCanvasPoint(e);
        updateDirectionalPress(pt);
    };

    const clearPresses = () => {
        leftPressed = false;
        rightPressed = false;
        if (activePowerups.fly) {
            upPressed = false;
            downPressed = false;
        }
    };
    const onPointerUp = (e) => {
        pointerActive = false;
        clearPresses();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('touchstart', onPointerDown, { passive: false });
    canvas.addEventListener('touchmove', onPointerMove, { passive: false });
    canvas.addEventListener('touchend', onPointerUp, { passive: false });
    canvas.addEventListener('touchcancel', onPointerUp, { passive: false });

    const mapPress = (action, pressed) => {
        if (action === 'left') leftPressed = pressed;
        if (action === 'right') rightPressed = pressed;
        if (action === 'jump') {
            if (pressed) {
                upPressed = true;
                // Trigger jump on press similar to keyboard
                if (!player.isJumping && !activePowerups.fly && player.canJump) {
                    player.isJumping = true;
                    player.jumpVelocity = player.jumpSpeed;
                    player.canJump = false;
                    player.jumpCooldown = 15;
                }
            } else {
                upPressed = false;
            }
        }
    };

    const buttons = controlsEl.querySelectorAll('.control-btn');
    buttons.forEach(btn => {
        const action = btn.getAttribute('data-action');
        const onDown = (e) => { e.preventDefault(); mapPress(action, true); };
        const onUp = (e) => { e.preventDefault(); mapPress(action, false); };
        btn.addEventListener('touchstart', onDown, { passive: false });
        btn.addEventListener('touchend', onUp, { passive: false });
        btn.addEventListener('touchcancel', onUp, { passive: false });
        btn.addEventListener('pointerdown', onDown);
        btn.addEventListener('pointerup', onUp);
        btn.addEventListener('pointercancel', onUp);
        btn.addEventListener('mousedown', onDown);
        btn.addEventListener('mouseup', onUp);
        btn.addEventListener('mouseleave', onUp);
    });

    // Prevent context menu on long press
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    // Allow tap to start from intro
    const startFromIntro = (e) => {
        if (gameState === 'intro') {
            e.preventDefault();
            // Start gameplay music asap on user gesture
            try { playBackgroundMusic(); } catch {}
            startGamePlay();
        }
    };
    canvas.addEventListener('pointerdown', startFromIntro);
    canvas.addEventListener('touchstart', startFromIntro, { passive: false });
}

// Leaderboard removed: standalone offline game

// Leaderboard removed

// Event listeners for keyboard controls
document.addEventListener('keydown', keyDownHandler);
document.addEventListener('keyup', keyUpHandler);

// Function to reset leaderboard
// resetLeaderboard removed

function keyDownHandler(e) {
    if (e.key === 'ArrowRight' || e.key === 'Right' || e.key === 'd' || e.key === 'D') {
        rightPressed = true;
    } else if (e.key === 'ArrowLeft' || e.key === 'Left' || e.key === 'a' || e.key === 'A') {
        leftPressed = true;
    } else if (e.key === 'ArrowUp' || e.key === 'Up' || e.key === 'w' || e.key === 'W') {
        upPressed = true;
        // Initiate jump if not already jumping, not flying, and cooldown is over
        if (!player.isJumping && !activePowerups.fly && player.canJump) {
            player.isJumping = true;
            player.jumpVelocity = player.jumpSpeed;
            player.canJump = false;
            player.jumpCooldown = 15; // Set cooldown to prevent spam jumping
        }
    } else if (e.key === 'ArrowDown' || e.key === 'Down' || e.key === 's' || e.key === 'S') {
        downPressed = true;
    }
}

function keyUpHandler(e) {
    if (e.key === 'ArrowRight' || e.key === 'Right' || e.key === 'd' || e.key === 'D') {
        rightPressed = false;
    } else if (e.key === 'ArrowLeft' || e.key === 'Left' || e.key === 'a' || e.key === 'A') {
        leftPressed = false;
    } else if (e.key === 'ArrowUp' || e.key === 'Up' || e.key === 'w' || e.key === 'W') {
        upPressed = false;
    } else if (e.key === 'ArrowDown' || e.key === 'Down' || e.key === 's' || e.key === 'S') {
        downPressed = false;
    }
}

// Handle space key press on intro screen
function handleIntroSpaceKey(e) {
    if (e.code === 'Space' && gameState === "intro") {
        // Reset the game first
        resetGame();
        
        // Start the game
        gameState = "playing";
        
        // Debug log to check level
        console.log("Game starting with level:", level);
        
        // Reset intro animations for next time
        introTimer = 0;
        introFruits = [];
        introParticles = [];
        titleScale = 0;
        titleRotation = 0;
        subtitleOpacity = 0;
        instructionsOpacity = 0;
        
        // Stop intro WebAudio then start gameplay BGM (WebAudio)
        try { stopIntroMusic(); } catch {}
        // Start spawning fruits
        spawnFruit();
        // Play background music
        try { startBgmMusic(); } catch {}
    }
}

document.addEventListener('keydown', handleIntroSpaceKey);

// Unified function to start gameplay from intro (used by Space key and mobile tap)
function startGamePlay() {
    // Reset the game first
    resetGame();
    // Start the game
    gameState = 'playing';
    console.log('Game starting with level:', level);
    // Reset intro animations for next time
    introTimer = 0;
    introFruits = [];
    introParticles = [];
    titleScale = 0;
    titleRotation = 0;
    subtitleOpacity = 0;
    instructionsOpacity = 0;
    // Stop intro WebAudio; then begin gameplay (WebAudio BGM)
    try { stopIntroMusic(); } catch {}
    spawnFruit();
    try { startBgmMusic(); } catch {}
}

// Initialize mobile control listeners after DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setupMobileControls();
        try { _loadSfxBuffers(); } catch {}
        try { _loadMusicBuffers(); } catch {}
    });
} else {
    setupMobileControls();
    try { _loadSfxBuffers(); } catch {}
    try { _loadMusicBuffers(); } catch {}
}

// Basic lifecycle handling for audio on tab visibility
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        try { backgroundMusic.pause(); } catch {}
        try { introThemeMusic.pause(); } catch {}
    } else {
        // Resume WebAudio context if needed
        try { if (_ensureWaCtx() && _waCtx.state === 'suspended') { _waCtx.resume(); startAudioKeepAlive(); } } catch {}
        if (gameState === 'playing') {
            playBackgroundMusic();
        } else if (gameState === 'intro') {
            playIntroThemeMusic();
        }
    }
});

// Auto-resume if AudioContext gets suspended for any reason
try {
    const ctx = _ensureWaCtx();
    if (ctx) {
        ctx.onstatechange = () => {
            try {
                if (ctx.state === 'suspended') {
                    ctx.resume().catch(()=>{});
                }
            } catch {}
        };
    }
} catch {}

// Create a new fruit
function createFruit() {
    // Determine if we should create a microbe or a regular fruit
    let fruitType;
    
    if (level >= 3 && Math.random() < microbeChance) {
        // Create a microbe (last item in fruitTypes array)
        fruitType = fruitTypes[fruitTypes.length - 1];
    } else {
        // Create a regular fruit (any fruit except the last one which is the microbe)
        fruitType = fruitTypes[Math.floor(Math.random() * (fruitTypes.length - 1))];
    }
    
    const speedMultiplier = 20 / fruitType.size; // Adjust speed based on size
    const baseSpeed = 1; // Base speed
    const fruitSpeed = baseSpeed * speedMultiplier * fruitType.speedFactor;
    
    // Calculate dynamic points based on speed
    const basePoints = fruitType.points;
    const speedBonus = Math.round(fruitSpeed * 10); // Convert speed to bonus points
    const dynamicPoints = basePoints + speedBonus;
    
    // Find a position that's not too close to other fruits
    let validPosition = false;
    let newX, attempts = 0;
    const MIN_DISTANCE = fruitType.size * 1.5; // Minimum distance between fruits
    const MAX_ATTEMPTS = 10; // Maximum attempts to find a valid position
    
    while (!validPosition && attempts < MAX_ATTEMPTS) {
        attempts++;
        validPosition = true;
        newX = Math.random() * (canvas.width - fruitType.size);
        
        // Check distance from all existing fruits
        for (let i = 0; i < fruits.length; i++) {
            const existingFruit = fruits[i];
            const distance = Math.abs(newX - existingFruit.x);
            
            // If too close to another fruit, try again
            if (distance < MIN_DISTANCE) {
                validPosition = false;
                break;
            }
        }
    }
    
    // Create the fruit
    fruits.push({
        x: newX || Math.random() * (canvas.width - fruitType.size), // Use newX if found, otherwise random
        y: -fruitType.size,
        size: fruitType.size,
        speed: fruitSpeed,
        color: fruitType.color,
        points: dynamicPoints, // Use dynamic points based on speed
        basePoints: fruitType.points, // Store original base points for reference
        name: fruitType.name,
        emoji: fruitType.emoji,
        isMicrobe: fruitType.name === 'Microbe'
    });
}

// Create a new powerup
function createPowerup() {
    // Determine if this should be a health pill (15% chance, increased from 5%)
    let powerupType;
    if (Math.random() < 0.15) {
        // Find the health pill in the powerupTypes array
        powerupType = powerupTypes.find(type => type.effect === 'healthPill');
    } else {
        // Filter out health pill from regular powerup selection
        const regularPowerups = powerupTypes.filter(type => type.effect !== 'healthPill');
        powerupType = regularPowerups[Math.floor(Math.random() * regularPowerups.length)];
    }
    
    powerups.push({
        x: Math.random() * (canvas.width - 30),
        y: -30,
        size: 30,
        speed: 1, // Reduced speed (was 2)
        color: powerupType.color,
        effect: powerupType.effect,
        name: powerupType.name,
        symbol: powerupType.symbol
    });
}

// Create a new bomb
function dropBomb() {
    const bombSize = 15;
    bombs.push({
        x: plane.x + plane.width / 2,
        y: plane.y + plane.height,
        size: bombSize,
        speed: 1.5, // Reduced speed (was 3)
        exploded: false
    });
    
    // Play falling bomb sound effect (prefer WebAudio)
    try { playSfx('fallingBomb', 0.9); } catch {}
}

// Draw the player (Boozy with cart)
function drawPlayer() {
    // Draw shadow under player for 3D effect
    ctx.beginPath();
    ctx.ellipse(
        player.x + player.width / 2, 
        player.y + player.height + 5, 
        player.width / 2, 
        player.height / 8, 
        0, 0, Math.PI * 2
    );
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fill();
    
    // Determine which cart image to use based on powerup
    const cartImage = activePowerups.bigBasket ? boozyBigCartImage : boozyCartImage;
    
    // Calculate cart dimensions
    const cartWidth = activePowerups.bigBasket ? player.width * 1.5 : player.width;
    const cartHeight = player.height;
    
    // Draw the Boozy cart image
    ctx.drawImage(
        cartImage,
        player.x - (cartWidth - player.width) / 2, // Center the cart on player x position
        player.y,
        cartWidth,
        cartHeight
    );
}

// Draw balloons
function drawBalloon() {
    balloons.forEach(balloon => {
        if (balloon.active) {
            // Draw balloon shadow
            ctx.beginPath();
            ctx.arc(balloon.x + 5, balloon.y + 5, balloon.radius, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
            ctx.fill();
            ctx.closePath();
            
            // Create gradient for balloon body
            const balloonGradient = ctx.createRadialGradient(
                balloon.x - balloon.radius / 3, 
                balloon.y - balloon.radius / 3,
                0,
                balloon.x,
                balloon.y,
                balloon.radius
            );
            
            // Get lighter and darker versions of balloon color
            const baseColor = balloon.color;
            let lightColor, darkColor;
            
            // Parse the color to get RGB values
            if (baseColor.startsWith('#')) {
                // Hex color
                const r = parseInt(baseColor.substr(1, 2), 16);
                const g = parseInt(baseColor.substr(3, 2), 16);
                const b = parseInt(baseColor.substr(5, 2), 16);
                
                // Create lighter and darker versions
                lightColor = `rgb(${Math.min(255, r + 70)}, ${Math.min(255, g + 70)}, ${Math.min(255, b + 70)})`;
                darkColor = `rgb(${Math.max(0, r - 40)}, ${Math.max(0, g - 40)}, ${Math.max(0, b - 40)})`;
            } else {
                // Default fallback colors if parsing fails
                lightColor = '#FFADD6';
                darkColor = '#D60067';
            }
            
            balloonGradient.addColorStop(0, lightColor);
            balloonGradient.addColorStop(0.6, baseColor);
            balloonGradient.addColorStop(1, darkColor);
            
            // Draw balloon body with gradient
            ctx.beginPath();
            ctx.arc(balloon.x, balloon.y, balloon.radius, 0, Math.PI * 2);
            ctx.fillStyle = balloonGradient;
            ctx.fill();
            ctx.closePath();
            
            // Add highlight reflection
            ctx.beginPath();
            ctx.arc(
                balloon.x - balloon.radius / 3,
                balloon.y - balloon.radius / 3,
                balloon.radius / 3,
                0, Math.PI * 2
            );
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fill();
            ctx.closePath();
            
            // Add slight border for definition
            ctx.beginPath();
            ctx.arc(balloon.x, balloon.y, balloon.radius, 0, Math.PI * 2);
            ctx.strokeStyle = darkColor;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.closePath();
            
            // Draw balloon knot with gradient
            const knotGradient = ctx.createRadialGradient(
                balloon.x - 2, 
                balloon.y + balloon.radius + 4,
                1,
                balloon.x,
                balloon.y + balloon.radius + 5,
                5
            );
            knotGradient.addColorStop(0, '#FF8DC6');
            knotGradient.addColorStop(1, '#FF69B4');
            
            ctx.beginPath();
            ctx.arc(balloon.x, balloon.y + balloon.radius + 5, 5, 0, Math.PI * 2);
            ctx.fillStyle = knotGradient;
            ctx.fill();
            ctx.closePath();
            
            // Add knot highlight
            ctx.beginPath();
            ctx.arc(balloon.x - 1, balloon.y + balloon.radius + 4, 1.5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.fill();
            ctx.closePath();
            
            // Draw balloon string with slight curve for 3D effect
            ctx.beginPath();
            ctx.moveTo(balloon.x, balloon.y + balloon.radius + 10);
            
            // Add slight wave to string based on balloon movement
            const stringWave = Math.sin(Date.now() / 300 + balloon.x) * 3;
            
            ctx.bezierCurveTo(
                balloon.x + stringWave, 
                balloon.y + balloon.radius + 15,
                balloon.x - stringWave, 
                balloon.y + balloon.radius + 20,
                balloon.x, 
                balloon.y + balloon.radius + 30
            );
            
            // Create gradient for string
            const stringGradient = ctx.createLinearGradient(
                balloon.x, balloon.y + balloon.radius + 10,
                balloon.x, balloon.y + balloon.radius + 30
            );
            stringGradient.addColorStop(0, '#FFC0CB');
            stringGradient.addColorStop(1, '#FF69B4');
            
            ctx.strokeStyle = stringGradient;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.closePath();
        }
    });
}

// Draw plane and bombs
function drawPlaneAndBombs() {
    // Draw plane if active
    if (plane.active) {
        ctx.save();
        
        // Position at the plane's coordinates
        ctx.translate(plane.x, plane.y);
        
        // Flip the plane based on direction (reverse the logic)
        if (plane.direction > 0) {
            ctx.scale(-1, 1);
            ctx.translate(-plane.width, 0);
        }
        
        // Draw the plane image
        ctx.drawImage(planeImage, 0, 0, plane.width, plane.height);
        
        ctx.restore();
    }
    
    // Draw bombs
    for (let i = 0; i < bombs.length; i++) {
        const bomb = bombs[i];
        
        if (bomb.exploded) {
            // Draw explosion
            ctx.font = `${bomb.size * 3}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('💥', bomb.x, bomb.y);
        } else {
            // Draw bomb with a white background circle to make it more visible
            ctx.save();
            ctx.fillStyle = 'white';
            ctx.beginPath();
            ctx.arc(bomb.x, bomb.y, bomb.size * 1.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = `${bomb.size * 2.5}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('💣', bomb.x, bomb.y);
            ctx.restore();
        }
    }
}

// Draw fruits
function drawFruits() {
    // Reset any global settings that might affect opacity
    ctx.globalAlpha = 1.0;
    
    for (let i = 0; i < fruits.length; i++) {
        const fruit = fruits[i];
        
        // Get the fruit type
        const fruitType = fruitTypes.find(type => type.name === fruit.name);
        
        if (fruitType && fruitType.emoji) {
            // Save the current context state
            ctx.save();
            
            // Force full opacity
            ctx.globalAlpha = 1.0;
            
            // Set solid fill style for text
            ctx.fillStyle = "#000000"; // Solid black as base
            
            // Draw fruit emoji with larger size for better visibility
            ctx.font = `${fruit.size * 2}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            
            // Draw the emoji
            ctx.fillText(
                fruitType.emoji,
                fruit.x + fruit.size / 2,
                fruit.y + fruit.size / 2
            );
            
            // Restore the context state
            ctx.restore();
        }
    }
    
    // Draw splats
    for (let i = 0; i < splats.length; i++) {
        const splat = splats[i];
        
        // Save the current context state
        ctx.save();
        
        // Force full opacity
        ctx.globalAlpha = 1.0;
        
        // Set solid fill style for text
        ctx.fillStyle = "#000000"; // Solid black as base
        
        // Draw splat emoji with a more compatible font
        ctx.font = `${splat.size * 1.2}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        ctx.fillText(
            splat.emoji,
            splat.x + splat.size / 2,
            splat.y
        );
        
        // Restore the context state
        ctx.restore();
        
        // Update splat lifetime
        splat.timer--;
        
        // Remove splat if lifetime is over
        if (splat.timer <= 0) {
            splats.splice(i, 1);
            i--;
        }
    }
}

// Draw powerups
function drawPowerups() {
    powerups.forEach(powerup => {
        // Draw shadow
        ctx.beginPath();
        ctx.arc(powerup.x + powerup.size / 2 + 3, powerup.y + powerup.size / 2 + 3, powerup.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fill();
        
        // Create gradient for powerup background
        const gradient = ctx.createRadialGradient(
            powerup.x + powerup.size / 2 - powerup.size / 4, 
            powerup.y + powerup.size / 2 - powerup.size / 4,
            0,
            powerup.x + powerup.size / 2,
            powerup.y + powerup.size / 2,
            powerup.size / 2
        );
        
        // Get base color and create lighter version for highlight
        const baseColor = powerup.color;
        let lightColor, darkColor;
        
        // Parse the color to get RGB values
        if (baseColor.startsWith('#')) {
            // Hex color
            const r = parseInt(baseColor.substr(1, 2), 16);
            const g = parseInt(baseColor.substr(3, 2), 16);
            const b = parseInt(baseColor.substr(5, 2), 16);
            
            // Create lighter and darker versions
            lightColor = `rgb(${Math.min(255, r + 70)}, ${Math.min(255, g + 70)}, ${Math.min(255, b + 70)})`;
            darkColor = `rgb(${Math.max(0, r - 40)}, ${Math.max(0, g - 40)}, ${Math.max(0, b - 40)})`;
        } else {
            // Default fallback colors if parsing fails
            lightColor = '#FFCCCC';
            darkColor = '#990000';
        }
        
        gradient.addColorStop(0, lightColor);
        gradient.addColorStop(0.7, baseColor);
        gradient.addColorStop(1, darkColor);
        
        // Draw circle background with gradient
        ctx.beginPath();
        ctx.arc(powerup.x + powerup.size / 2, powerup.y + powerup.size / 2, powerup.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
        
        // Add highlight
        ctx.beginPath();
        ctx.arc(
            powerup.x + powerup.size / 2 - powerup.size / 4,
            powerup.y + powerup.size / 2 - powerup.size / 4,
            powerup.size / 6,
            0, Math.PI * 2
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.fill();
        
        // Add slight border for definition
        ctx.beginPath();
        ctx.arc(powerup.x + powerup.size / 2, powerup.y + powerup.size / 2, powerup.size / 2, 0, Math.PI * 2);
        ctx.strokeStyle = darkColor;
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw symbol with shadow effect
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.font = '20px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(powerup.symbol, powerup.x + powerup.size / 2 + 1, powerup.y + powerup.size / 2 + 1);
        
        // Draw symbol
        ctx.fillStyle = '#FFF';
        ctx.fillText(powerup.symbol, powerup.x + powerup.size / 2, powerup.y + powerup.size / 2);
        
        // Add pulsing glow effect
        const pulseSize = powerup.size / 2 + Math.sin(Date.now() / 300) * 3;
        ctx.beginPath();
        ctx.arc(powerup.x + powerup.size / 2, powerup.y + powerup.size / 2, pulseSize, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fill();
    });
}

// Draw active powerup indicators
function drawPowerupIndicators() {
    let y = 50;
    
    if (activePowerups.speed) {
        // Create gradient background for indicator
        const speedGradient = ctx.createLinearGradient(5, y - 15, 200, y + 5);
        speedGradient.addColorStop(0, 'rgba(255, 0, 0, 0.2)');
        speedGradient.addColorStop(1, 'rgba(255, 0, 0, 0.6)');
        
        // Draw rounded rectangle with gradient
        ctx.beginPath();
        roundedRect(ctx, 5, y - 15, 200, 20, 5);
        ctx.fillStyle = speedGradient;
        ctx.fill();
        
        // Add highlight to top edge
        ctx.beginPath();
        ctx.moveTo(5, y - 15 + 5);
        ctx.lineTo(200, y - 15 + 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw text with shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '16px Arial';
        ctx.textAlign = 'left';
        ctx.fillText('🚀 Speed Boost: ' + Math.ceil(powerupTimers.speed / 60) + 's', 11, y + 1);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('🚀 Speed Boost: ' + Math.ceil(powerupTimers.speed / 60) + 's', 10, y);
        y += 25;
    }
    
    if (activePowerups.bigBasket) {
        // Create gradient background for indicator
        const basketGradient = ctx.createLinearGradient(5, y - 15, 200, y + 5);
        basketGradient.addColorStop(0, 'rgba(0, 0, 255, 0.2)');
        basketGradient.addColorStop(1, 'rgba(0, 0, 255, 0.6)');
        
        // Draw rounded rectangle with gradient
        ctx.beginPath();
        roundedRect(ctx, 5, y - 15, 200, 20, 5);
        ctx.fillStyle = basketGradient;
        ctx.fill();
        
        // Add highlight to top edge
        ctx.beginPath();
        ctx.moveTo(5, y - 15 + 5);
        ctx.lineTo(200, y - 15 + 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw text with shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '16px Arial';
        ctx.textAlign = 'left';
        ctx.fillText('🧺 Big Basket: ' + Math.ceil(powerupTimers.bigBasket / 60) + 's', 11, y + 1);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('🧺 Big Basket: ' + Math.ceil(powerupTimers.bigBasket / 60) + 's', 10, y);
        y += 25;
    }
    
    if (activePowerups.fly) {
        // Create gradient background for indicator
        const flyGradient = ctx.createLinearGradient(5, y - 15, 200, y + 5);
        flyGradient.addColorStop(0, 'rgba(153, 50, 204, 0.2)');
        flyGradient.addColorStop(1, 'rgba(153, 50, 204, 0.6)');
        
        // Draw rounded rectangle with gradient
        ctx.beginPath();
        roundedRect(ctx, 5, y - 15, 200, 20, 5);
        ctx.fillStyle = flyGradient;
        ctx.fill();
        
        // Add highlight to top edge
        ctx.beginPath();
        ctx.moveTo(5, y - 15 + 5);
        ctx.lineTo(200, y - 15 + 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw text with shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '16px Arial';
        ctx.textAlign = 'left';
        ctx.fillText('🦋 Flying: ' + Math.ceil(powerupTimers.fly / 60) + 's', 11, y + 1);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('🦋 Flying: ' + Math.ceil(powerupTimers.fly / 60) + 's', 10, y);
        y += 25;
    }
    
    if (activePowerups.net) {
        // Create gradient background for indicator
        const netGradient = ctx.createLinearGradient(5, y - 15, 200, y + 5);
        netGradient.addColorStop(0, 'rgba(50, 205, 50, 0.2)');
        netGradient.addColorStop(1, 'rgba(50, 205, 50, 0.6)');
        
        // Draw rounded rectangle with gradient
        ctx.beginPath();
        roundedRect(ctx, 5, y - 15, 200, 20, 5);
        ctx.fillStyle = netGradient;
        ctx.fill();
        
        // Add highlight to top edge
        ctx.beginPath();
        ctx.moveTo(5, y - 15 + 5);
        ctx.lineTo(200, y - 15 + 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw text with shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '16px Arial';
        ctx.textAlign = 'left';
        ctx.fillText('🌐 Safety Net: ' + Math.ceil(powerupTimers.net / 60) + 's', 11, y + 1);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('🌐 Safety Net: ' + Math.ceil(powerupTimers.net / 60) + 's', 10, y);
        y += 25;
    }
    
    if (activePowerups.slowFruit) {
        // Create gradient background for indicator
        const slowGradient = ctx.createLinearGradient(5, y - 15, 200, y + 5);
        slowGradient.addColorStop(0, 'rgba(255, 215, 0, 0.2)');
        slowGradient.addColorStop(1, 'rgba(255, 215, 0, 0.6)');
        
        // Draw rounded rectangle with gradient
        ctx.beginPath();
        roundedRect(ctx, 5, y - 15, 200, 20, 5);
        ctx.fillStyle = slowGradient;
        ctx.fill();
        
        // Add highlight to top edge
        ctx.beginPath();
        ctx.moveTo(5, y - 15 + 5);
        ctx.lineTo(200, y - 15 + 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw text with shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '16px Arial';
        ctx.textAlign = 'left';
        ctx.fillText('⏱️ Slow Fruit: ' + Math.ceil(powerupTimers.slowFruit / 60) + 's', 11, y + 1);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('⏱️ Slow Fruit: ' + Math.ceil(powerupTimers.slowFruit / 60) + 's', 10, y);
    }
    
    if (activePowerups.healthPill) {
        // Create gradient background for indicator
        const healthGradient = ctx.createLinearGradient(5, y - 15, 200, y + 5);
        healthGradient.addColorStop(0, 'rgba(0, 255, 0, 0.2)');
        healthGradient.addColorStop(1, 'rgba(0, 255, 0, 0.6)');
        
        // Draw rounded rectangle with gradient
        ctx.beginPath();
        roundedRect(ctx, 5, y - 15, 200, 20, 5);
        ctx.fillStyle = healthGradient;
        ctx.fill();
        
        // Add highlight to top edge
        ctx.beginPath();
        ctx.moveTo(5, y - 15 + 5);
        ctx.lineTo(200, y - 15 + 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw text with shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '16px Arial';
        ctx.textAlign = 'left';
        ctx.fillText('💊 Health Boost: ' + Math.ceil(powerupTimers.healthPill / 60) + 's', 11, y + 1);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('💊 Health Boost: ' + Math.ceil(powerupTimers.healthPill / 60) + 's', 10, y);
    }
}

// Helper function to draw rounded rectangles
function roundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

// Draw safety net
function drawSafetyNet() {
    if (activePowerups.net) {
        // Draw the net shadow
        ctx.beginPath();
        ctx.moveTo(0, canvas.height - 18);
        ctx.lineTo(canvas.width, canvas.height - 18);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.stroke();
        
        // Create gradient for the main net line
        const netGradient = ctx.createLinearGradient(
            0, canvas.height - 20,
            canvas.width, canvas.height - 20
        );
        netGradient.addColorStop(0, '#32CD32');
        netGradient.addColorStop(0.5, '#7FFF00');
        netGradient.addColorStop(1, '#32CD32');
        
        // Draw the net
        ctx.beginPath();
        ctx.moveTo(0, canvas.height - 20);
        ctx.lineTo(canvas.width, canvas.height - 20);
        ctx.strokeStyle = netGradient;
        ctx.lineWidth = 3;
        ctx.stroke();
        
        // Add highlight to the top of the net
        ctx.beginPath();
        ctx.moveTo(0, canvas.height - 21);
        ctx.lineTo(canvas.width, canvas.height - 21);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw net pattern with gradient
        for (let x = 0; x < canvas.width; x += 20) {
            // Create gradient for each net strand
            const strandGradient = ctx.createLinearGradient(
                x, canvas.height - 20,
                x + 10, canvas.height - 10
            );
            strandGradient.addColorStop(0, '#32CD32');
            strandGradient.addColorStop(1, '#228B22');
            
            ctx.beginPath();
            ctx.moveTo(x, canvas.height - 20);
            ctx.lineTo(x + 10, canvas.height - 10);
            ctx.strokeStyle = strandGradient;
            ctx.lineWidth = 1;
            ctx.stroke();
            
            // Add highlight to each strand
            ctx.beginPath();
            ctx.moveTo(x, canvas.height - 20);
            ctx.lineTo(x + 5, canvas.height - 15);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 0.5;
            ctx.stroke();
        }
        
        // Add horizontal strands for more net-like appearance
        for (let y = canvas.height - 20; y <= canvas.height - 10; y += 5) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.strokeStyle = 'rgba(50, 205, 50, 0.5)';
            ctx.lineWidth = 0.5;
            ctx.stroke();
        }
    }
}

// Update balloons position and check for bounces
function updateBalloons() {
    for (let b = 0; b < balloons.length; b++) {
        const balloon = balloons[b];
        
        if (balloon.active) {
            // Update balloon position
            balloon.x += balloon.speedX;
            balloon.y += balloon.speedY;
            balloon.speedY += balloon.gravity;
            
            // Add gentle floating motion
            balloon.floatTimer++;
            if (balloon.floatTimer >= balloon.floatInterval) {
                balloon.floatTimer = 0;
                // Random slight change in horizontal direction to simulate floating
                balloon.speedX += (Math.random() - 0.5) * 0.3;
                // Keep horizontal speed within reasonable bounds
                balloon.speedX = Math.max(-1.5, Math.min(1.5, balloon.speedX));
            }
            
            // Bounce off walls with dampening
            if (balloon.x - balloon.radius < 0) {
                balloon.x = balloon.radius;
                balloon.speedX = Math.abs(balloon.speedX) * 0.9; // Dampening effect
            } else if (balloon.x + balloon.radius > canvas.width) {
                balloon.x = canvas.width - balloon.radius;
                balloon.speedX = -Math.abs(balloon.speedX) * 0.9; // Dampening effect
            }
            
            // Bounce off ceiling with dampening
            if (balloon.y - balloon.radius < 0) {
                balloon.y = balloon.radius;
                balloon.speedY = Math.abs(balloon.speedY) * 0.8; // Dampening effect
            }
            
            // Check for head bounce
            const headX = player.x + player.width / 2;
            const headY = player.y + 15;
            const headRadius = 15;
            
            const dx = balloon.x - headX;
            const dy = balloon.y - headY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < balloon.radius + headRadius && balloon.speedY > 0) {
                balloon.speedY = balloon.bounceVelocity;
                // Add a small random horizontal movement on bounce
                balloon.speedX += (Math.random() - 0.5) * 0.5;
                balloonBounces++;
                
                // Award points for every 5 bounces
                if (balloonBounces % 5 === 0) {
                    score += 50;
                    scoreElement.textContent = score;
                    
                    // Show message about balloon bonus
                    message = "Balloon bonus: +50 points!";
                    showMessage = true;
                    messageTimer = 0;
                }
            }
            
            // Check if balloon hit the ground
            if (balloon.y + balloon.radius > canvas.height) {
                // Reset balloon
                balloon.active = false;
                setTimeout(() => {
                    // Remove the balloon from the array
                    balloons.splice(balloons.indexOf(balloon), 1);
                    
                    // Create a new balloon if below max
                    if (balloons.length < maxBalloons) {
                        createBalloon();
                    }
                }, 3000); // Respawn balloon after 3 seconds
            }
        }
    }
    
    // Create new balloons if we're below the maximum
    if (balloons.length < maxBalloons && Math.random() < 0.005) {
        createBalloon();
    }
}

// Create a new balloon
function createBalloon() {
    // Create a new balloon with random properties
    const balloon = {
        x: Math.random() * (canvas.width - 2 * balloonTemplate.radius) + balloonTemplate.radius,
        y: 100,
        radius: balloonTemplate.radius,
        color: getRandomBalloonColor(),
        speedX: (Math.random() - 0.5) * 1.5,
        speedY: -0.5, // Start with slight upward movement
        gravity: balloonTemplate.gravity,
        bounceVelocity: balloonTemplate.bounceVelocity,
        active: true,
        floatTimer: 0, // Timer for random floating movement
        floatInterval: balloonTemplate.floatInterval
    };
    
    balloons.push(balloon);
}

// Get a random balloon color
function getRandomBalloonColor() {
    const colors = [
        '#FF1493', // Deep Pink
        '#FF69B4', // Hot Pink
        '#FFB6C1', // Light Pink
        '#87CEFA', // Light Sky Blue
        '#00BFFF', // Deep Sky Blue
        '#1E90FF', // Dodger Blue
        '#7FFFD4', // Aquamarine
        '#00FF7F', // Spring Green
        '#ADFF2F', // Green Yellow
        '#FFD700'  // Gold
    ];
    
    return colors[Math.floor(Math.random() * colors.length)];
}

// Reset balloons
function resetBalloons() {
    // Clear all balloons
    balloons.length = 0;
    
    // Create initial balloons
    for (let i = 0; i < maxBalloons; i++) {
        createBalloon();
    }
    
    balloonBounces = 0;
}

// Update game state
function update() {
    // Update player
    updatePlayer();
    
    // Update jump physics
    updateJumpPhysics();
    
    // Only update regular game elements if boss is not active
    if (!bossActive) {
        // Update fruits
        updateFruits();
        
        // Update powerups
        updatePowerups();
        
        // Update balloons
        updateBalloons();
    }
    
    // Update wave animation
    if (player.waving) {
        player.waveTimer++;
        if (player.waveTimer > 30) { // Wave for half a second
            player.waving = false;
            player.waveTimer = 0;
        }
    }
    
    // Update message timer
    if (showMessage) {
        messageTimer++;
        if (messageTimer > 120) { // Show message for 2 seconds
            showMessage = false;
            messageTimer = 0;
        }
    }
    
    // Create new powerups rarely (original probability)
    if (Math.random() < 0.0005) {
        createPowerup();
    }
    
    // Update powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
        const powerup = powerups[i];
        powerup.y += powerup.speed;
        
        // Check if powerup is caught
        if (
            powerup.y + powerup.size > player.y &&
            powerup.y < player.y + player.height &&
            powerup.x + powerup.size > player.x &&
            powerup.x < player.x + player.width
        ) {
            // Apply powerup effect
            if (powerup.effect === 'speed') {
                activePowerups.speed = true;
                player.speed = player.originalSpeed * 1.5; // 1.5x speed
                powerupTimers.speed = POWERUP_DURATION;
            } else if (powerup.effect === 'bigBasket') {
                activePowerups.bigBasket = true;
                powerupTimers.bigBasket = POWERUP_DURATION;
            } else if (powerup.effect === 'fly') {
                // Only play voice clip once when first activating
                const wasActive = activePowerups.fly;
                activePowerups.fly = true;
                // Refresh/extend duration regardless
                powerupTimers.fly = POWERUP_DURATION;
                if (!wasActive) {
                    try { playSfx('flying', 1.0); } catch {}
                }
            } else if (powerup.effect === 'net') {
                activePowerups.net = true;
                powerupTimers.net = POWERUP_DURATION;
            } else if (powerup.effect === 'slowFruit') {
                activePowerups.slowFruit = true;
                powerupTimers.slowFruit = POWERUP_DURATION;
            } else if (powerup.effect === 'healthPill') {
                // Restore 30% health when health pill is collected
                health = Math.min(100, health + 30);
                
                // Play health pill sound
                try { playSfx('pills', 1.0); } catch {}
                
                // Show message about health restored
                message = `Health restored! Health: ${Math.ceil(health)}%`;
                showMessage = true;
                messageTimer = 0;
            }
            
            // Show big powerup announcement
            showPowerupAnnouncement = true;
            powerupAnnouncementTimer = 0;
            
            // Set announcement text based on powerup type
            switch(powerup.effect) {
                case 'speed':
                    powerupAnnouncementText = '🚀 SPEED BOOST!';
                    break;
                case 'bigBasket':
                    powerupAnnouncementText = '🧺 BIG BASKET!';
                    break;
                case 'fly':
                    powerupAnnouncementText = '🦋 FLYING!';
                    break;
                case 'net':
                    powerupAnnouncementText = '🌐 SAFETY NET!';
                    break;
                case 'slowFruit':
                    powerupAnnouncementText = '⏱️ SLOW FRUIT!';
                    break;
                case 'healthPill':
                    powerupAnnouncementText = '💊 HEALTH BOOST!';
                    break;
                default:
                    powerupAnnouncementText = 'POWERUP!';
            }
            
            powerups.splice(i, 1);
            i--;
            
            // Show message about powerup
            message = `${powerup.name} powerup activated!`;
            showMessage = true;
            messageTimer = 0;
            
            // Award points for collecting powerup
            score += 25;
            scoreElement.textContent = score;
            
            // Track for achievement
            powerupsCollected.add(powerup.effect);
            
            // Check if all powerups have been collected
            if (powerupsCollected.size >= 5 && !achievementsList.find(a => a.id === 'powerup_collector').unlocked) {
                unlockAchievement('powerup_collector');
            }
        }
        // Remove powerup if it goes off screen
        else if (powerup.y > canvas.height) {
            powerups.splice(i, 1);
            i--;
        }
    }
}

// Update jump physics
function updateJumpPhysics() {
    // Update jump if player is jumping
    if (player.isJumping) {
        // Apply gravity to jump velocity
        player.jumpVelocity += player.jumpGravity;
        
        // Update player position based on jump velocity
        player.y += player.jumpVelocity;
        
        // Check if player has landed
        if (player.y >= canvas.height - player.height - 20) {
            player.y = canvas.height - player.height - 20;
            player.isJumping = false;
        }
    }
    
    // Handle jump cooldown
    if (!player.canJump) {
        player.jumpCooldown--;
        if (player.jumpCooldown <= 0) {
            player.canJump = true;
        }
    }
}

// Update player movement and position
function updatePlayer() {
    // Apply movement with momentum
    if (rightPressed) {
        player.dx += player.speed * 0.2;
    } else if (leftPressed) {
        player.dx -= player.speed * 0.2;
    }
    
    // Handle flying movement if fly powerup is active
    if (activePowerups.fly) {
        if (upPressed) {
            player.y -= player.speed;
        } else if (downPressed) {
            player.y += player.speed;
        }
        
        // Keep player within vertical bounds
        if (player.y < 0) {
            player.y = 0;
        } else if (player.y + player.height > canvas.height - 20) {
            player.y = canvas.height - player.height - 20;
        }
    } else {
        // If not flying, player stays at the bottom (unless jumping)
        if (!player.isJumping) {
            player.y = canvas.height - player.height - 20; // Position player closer to the bottom edge
        }
    }
    
    // Apply friction to slow down movement
    player.dx *= player.friction;
    
    // Update player position with momentum
    player.x += player.dx;
    
    // Keep player within canvas bounds
    if (player.x < 0) {
        player.x = 0;
        player.dx = 0;
    } else if (player.x + player.width > canvas.width) {
        player.x = canvas.width - player.width;
        player.dx = 0;
    }
    
    // Update global player center coordinates for boss fight collision detection
    playerCenterX = player.x + player.width / 2;
    playerCenterY = player.y + player.height / 2;
}

// Update fruits
function updateFruits() {
    // Apply slow fruit powerup if active
    let speedMultiplier = activePowerups.slowFruit ? 0.5 : 1;
    
    // Update fruits
    for (let i = fruits.length - 1; i >= 0; i--) {
        const fruit = fruits[i];
        
        // Update fruit position
        fruit.y += fruit.speed * speedMultiplier;
        
        // Check if fruit is caught by player
        const basketTop = player.y + player.height - player.basketHeight;
        const basketBottom = player.y + player.height;
        const basketLeft = player.x + (player.width - (activePowerups.bigBasket ? player.basketWidth * 1.5 : player.basketWidth)) / 2;
        const basketRight = basketLeft + (activePowerups.bigBasket ? player.basketWidth * 1.5 : player.basketWidth);
        
        // Check collision with entire Boozy image instead of just the basket
        if ((fruit.y + fruit.size > player.y && 
             fruit.y < player.y + player.height && 
             fruit.x + fruit.size > player.x && 
             fruit.x < player.x + player.width) ||
            // Also keep the basket collision check as a fallback
            (fruit.y + fruit.size > basketTop && 
             fruit.y < basketBottom && 
             fruit.x + fruit.size > basketLeft && 
             fruit.x < basketRight)) {
            // Fruit caught!
            if (fruit.isMicrobe) {
                // Play retch sound when catching a microbe
                try { playSfx('retch', 1.0); } catch {}
                
                // Microbe caught - deduct 50 points
                score = Math.max(0, score - 50); // Don't go below 0
                scoreElement.textContent = score;
                
                // Show message about microbe
                message = `🦠 Microbe caught! -50 points!`;
                showMessage = true;
                messageTimer = 0;
                
                // Reset consecutive catches
                consecutiveCatches = 0;
            } else {
                // Play Mmm sound when catching a fruit
                try { playSfx('mmm', 1.0); } catch {}
                
                // Regular fruit caught - add points
                score += fruit.points;
                scoreElement.textContent = score;
                
                // Show message about points earned
                message = `${fruit.emoji} +${fruit.points} points!`;
                showMessage = true;
                messageTimer = 0;
                
                // Increment consecutive catches and fruits caught
                consecutiveCatches++;
                fruitsCaught++;
                
                // Check for level up with fixed number of fruits required
                if (fruitsCaught >= fruitsToNextLevel) {
                    level++;
                    fruitsCaught = 0;
                    fruitsToNextLevel = 10;
                    
                    message = `Level ${level}!`;
                    showMessage = true;
                    messageTimer = 0;
                }
                
                // Show celebration message for consecutive catches
                if (consecutiveCatches % 3 === 0) {
                    message = celebrations[Math.floor(Math.random() * celebrations.length)];
                    showMessage = true;
                    messageTimer = 0;
                    
                    // Player waves in celebration
                    player.waving = true;
                    player.waveTimer = 0;
                }
            }
            
            // Remove the fruit
            fruits.splice(i, 1);
        }
        // Check if fruit hits the safety net
        else if (activePowerups.net && fruit.y + fruit.size > canvas.height - 50) {
            // Make the fruit bounce back up
            fruit.speed = -Math.abs(fruit.speed); // Ensure upward movement
            
            // Position the fruit just above the net
            fruit.y = canvas.height - 60;
            
            // Show message about net bounce
            message = "🌐 Net bounce!";
            showMessage = true;
            messageTimer = 0;
        }
        // Check if fruit hits the ground
        else if (fruit.y + fruit.size > canvas.height - 50) {
            // Play splat sound (slightly louder to be audible on phone speakers)
            try { playSfx('splat', 1.2); } catch {}
            
            // Create a splat effect
            splats.push({
                x: fruit.x,
                y: canvas.height - 20,
                size: fruit.size,
                color: fruit.color,
                emoji: fruit.emoji, // Use the actual fruit emoji for the splat
                fruitType: fruit.name, // Store the fruit type for reference
                timer: 180 // Splat stays for 3 seconds at 60fps
            });
            
            // Remove the fruit immediately
            fruits.splice(i, 1);
            consecutiveCatches = 0;
            
            // Only lose health if it's not a microbe
            if (!fruit.isMicrobe) {
                // Lose health when a fruit is missed (20% health loss)
                health = Math.max(0, health - 20);
                
                // Show message about lost health
                message = `Missed fruit! Health: ${Math.ceil(health)}%`;
                showMessage = true;
                messageTimer = 0;
                
                // Game over if no health left
                if (health <= 0) {
                    gameOver = true;
                }
            }
        }
    }
    
    // Ensure we always have fruits spawning
    // Create new fruits based on a consistent spawn rate
    if (fruits.length < maxFruitsOnScreen && Math.random() < 0.03) {
        createFruit();
    }
    
    // Force spawn a fruit if there are none on screen for too long
    if (fruits.length === 0 && Math.random() < 0.08) {
        createFruit();
    }
}

// Update powerups
function updatePowerups() {
    // Update powerup timers
    if (activePowerups.speed) {
        powerupTimers.speed--;
        if (powerupTimers.speed <= 0) {
            activePowerups.speed = false;
            player.speed = player.originalSpeed;
        }
    }
    
    if (activePowerups.bigBasket) {
        powerupTimers.bigBasket--;
        if (powerupTimers.bigBasket <= 0) {
            activePowerups.bigBasket = false;
        }
    }
    
    // Handle fly powerup timer
    if (activePowerups.fly) {
        powerupTimers.fly--;
        if (powerupTimers.fly <= 0) {
            // No looping: just ensure any pending clip is stopped and reset state
            try { soundFlying.pause(); soundFlying.currentTime = 0; } catch {}
            activePowerups.fly = false;
        }
    }
    
    // Handle net powerup timer
    if (activePowerups.net) {
        powerupTimers.net--;
        if (powerupTimers.net <= 0) {
            activePowerups.net = false;
        }
    }
    
    // Handle slow fruit powerup timer
    if (activePowerups.slowFruit) {
        powerupTimers.slowFruit--;
        if (powerupTimers.slowFruit <= 0) {
            activePowerups.slowFruit = false;
        }
    }
    
    // Handle health pill powerup timer
    if (activePowerups.healthPill) {
        powerupTimers.healthPill--;
        if (powerupTimers.healthPill <= 0) {
            activePowerups.healthPill = false;
        }
    }
}

// Create explosion effect
function createExplosion(x, y, size) {
    // Add explosion visual effect
    const explosionParticles = 50; // Increased from 20
    const explosionSize = size * 5;
    
    // Create main explosion
    explosions.push({
        x: x,
        y: y,
        size: size * 3,
        type: 'main',
        color: '#FF5500',
        timer: 30,
        maxTimer: 30,
        emoji: '💥'
    });
    
    // Create explosion particles
    for (let i = 0; i < explosionParticles; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 3 + 1.5; // Faster particles
        const particleSize = Math.random() * 8 + 3; // Larger particles
        
        // Create a vibrant color palette for the explosion
        const colorOptions = [
            '#FF5500', // Orange
            '#FFCC00', // Yellow
            '#FF0000', // Red
            '#FFFFFF', // White (for sparks)
            '#FF9900'  // Light orange
        ];
        const color = colorOptions[Math.floor(Math.random() * colorOptions.length)];
        
        explosions.push({
            x: x,
            y: y,
            angle: angle,
            speed: speed,
            size: particleSize,
            type: 'particle',
            color: color,
            timer: Math.random() * 30 + 30, // Random duration for more natural look
            maxTimer: 60,
            gravity: Math.random() * 0.1 // Add a bit of gravity for some particles
        });
    }
    
    // Create smoke particles that rise up
    for (let i = 0; i < 20; i++) {
        const angle = -Math.PI/2 + (Math.random() * Math.PI/4 - Math.PI/8); // Mostly upward
        const speed = Math.random() * 1 + 0.5; // Slower smoke
        const smokeSize = Math.random() * 10 + 8; // Larger smoke particles
        
        // Smoke colors
        const smokeColors = [
            'rgba(100, 100, 100, 0.7)', // Gray smoke
            'rgba(80, 80, 80, 0.6)',    // Darker gray
            'rgba(120, 120, 120, 0.5)'  // Lighter gray
        ];
        const color = smokeColors[Math.floor(Math.random() * smokeColors.length)];
        
        explosions.push({
            x: x,
            y: y,
            angle: angle,
            speed: speed,
            size: smokeSize,
            type: 'smoke',
            color: color,
            timer: Math.random() * 60 + 60, // Smoke lasts longer
            maxTimer: 120,
            gravity: -0.05 // Negative gravity makes smoke rise
        });
    }
    
    // Show explosion message
    message = "BOOM! Watch out for bombs!";
    showMessage = true;
    messageTimer = 0;
    
    // Shake the screen more violently
    canvas.style.transform = 'translateX(8px) translateY(5px)';
    setTimeout(() => {
        canvas.style.transform = 'translateX(-8px) translateY(-5px)';
        setTimeout(() => {
            canvas.style.transform = 'translateX(5px) translateY(3px)';
            setTimeout(() => {
                canvas.style.transform = 'translateX(-5px) translateY(-3px)';
                setTimeout(() => {
                    canvas.style.transform = 'translateX(0) translateY(0)';
                }, 50);
            }, 50);
        }, 50);
    }, 50);
    
    // Check if player is caught in explosion
    const playerCenterX = player.x + player.width / 2;
    const playerCenterY = player.y + player.height / 2;
    
    const distance = Math.sqrt(
        Math.pow(playerCenterX - x, 2) + 
        Math.pow(playerCenterY - y, 2)
    );
    
    if (distance < explosionSize) { // Changed from explosionSize * 2
        // Player loses health (30% health loss for bomb explosion)
        health = Math.max(0, health - 30);
        
        // Show message about lost health
        message = `Caught in explosion! Health: ${Math.ceil(health)}%`;
        showMessage = true;
        messageTimer = 0;
        
        // Game over if no health left
        if (health <= 0) {
            gameOver = true;
        }
    }
    
    // Play explosion sound effect via WebAudio
    try { playSfx('explosion', 1.0); } catch {}
}

// Draw explosions
function drawExplosions() {
    for (let i = 0; i < explosions.length; i++) {
        const explosion = explosions[i];
        
        // Save the current context state
        ctx.save();
        
        if (explosion.type === 'main') {
            // Draw the main explosion with a glow effect
            const radius = explosion.size * (1 - explosion.timer / explosion.maxTimer);
            
            // Create a radial gradient for the glow
            const gradient = ctx.createRadialGradient(
                explosion.x, explosion.y, 0,
                explosion.x, explosion.y, radius * 2
            );
            
            // Add color stops to the gradient
            gradient.addColorStop(0, 'rgba(255, 255, 200, 0.8)');
            gradient.addColorStop(0.2, 'rgba(255, 100, 0, 0.6)');
            gradient.addColorStop(0.4, 'rgba(255, 50, 0, 0.4)');
            gradient.addColorStop(1, 'rgba(50, 0, 0, 0)');
            
            // Draw the explosion glow
            ctx.beginPath();
            ctx.arc(explosion.x, explosion.y, radius * 2, 0, Math.PI * 2);
            ctx.fillStyle = gradient;
            ctx.fill();
            
            // Draw the explosion emoji
            ctx.globalAlpha = 1.0;
            ctx.font = `${radius * 1.5}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(explosion.emoji, explosion.x, explosion.y);
        } else {
            // Calculate opacity based on remaining time
            const opacity = explosion.timer / explosion.maxTimer;
            
            // For smoke particles, make them grow as they rise
            if (explosion.type === 'smoke') {
                const growFactor = 1 + (1 - opacity) * 2;
                ctx.globalAlpha = opacity * 0.7; // Smoke is semi-transparent
                ctx.beginPath();
                ctx.arc(explosion.x, explosion.y, explosion.size * growFactor, 0, Math.PI * 2);
                ctx.fillStyle = explosion.color;
                ctx.fill();
            } else {
                // Regular explosion particles
                ctx.globalAlpha = opacity;
                ctx.beginPath();
                ctx.arc(explosion.x, explosion.y, explosion.size * opacity, 0, Math.PI * 2);
                ctx.fillStyle = explosion.color;
                ctx.fill();
            }
        }
        
        // Restore the context state
        ctx.restore();
    }
}

// Update explosions
function updateExplosions() {
    for (let i = explosions.length - 1; i >= 0; i--) {
        const explosion = explosions[i];
        
        // Update explosion timer
        explosion.timer--;
        
        // Remove explosion when timer reaches 0
        if (explosion.timer <= 0) {
            explosions.splice(i, 1);
            continue;
        }
        
        // Update explosion particles
        if (explosion.type === 'particle') {
            explosion.x += Math.cos(explosion.angle) * explosion.speed;
            explosion.y += Math.sin(explosion.angle) * explosion.speed;
            
            // Apply gravity to particle
            explosion.y += explosion.gravity * (1 - explosion.timer / explosion.maxTimer) * 5;
        }
    }
}

// Update plane and bombs
function updatePlaneAndBombs() {
    // Update plane position
    if (plane.active) {
        plane.x += plane.direction * plane.speed;
        
        // Check if plane has left the screen
        if ((plane.direction > 0 && plane.x > canvas.width + 100) || 
            (plane.direction < 0 && plane.x < -plane.width - 100)) {
            plane.active = false;
            plane.nextSpawnTime = Math.floor(Math.random() * 300) + 300; // Random time until next spawn
        }
        
        // Drop bombs based on level
        // Level 5: 1 bomb, Level 6: 2 bombs, etc. up to 5 bombs at level 9+
        if (!plane.hasDroppedBombs && plane.x > canvas.width * 0.3 && plane.x < canvas.width * 0.7) {
            // Determine number of bombs to drop based on level
            const bombsToDrop = Math.min(5, level - 4); // Level 5 = 1 bomb, Level 9+ = 5 bombs
            
            // Drop the bombs with a slight delay between each
            for (let i = 0; i < bombsToDrop; i++) {
                setTimeout(() => {
                    if (plane.active) { // Make sure plane is still active
                        dropBomb();
                    }
                }, i * 300); // 300ms delay between bombs
            }
            
            // Mark that this plane has already dropped its bombs
            plane.hasDroppedBombs = true;
        }
    } else {
        // Count down to next plane spawn
        plane.nextSpawnTime--;
        
        // Spawn new plane when counter reaches zero and level is 5 or above
        if (plane.nextSpawnTime <= 0 && level >= 5) {
            spawnPlane();
        }
    }
    
    // Update bombs
    for (let i = bombs.length - 1; i >= 0; i--) {
        const bomb = bombs[i];
        bomb.y += bomb.speed;
        
        // Check if bomb hits ground
        if (bomb.y > canvas.height - bomb.size && !bomb.exploded) {
            bomb.exploded = true;
            createExplosion(bomb.x, canvas.height - bomb.size, bomb.size);
            
            // Check if player is close to explosion
            const distX = Math.abs((player.x + player.width / 2) - bomb.x);
            const distY = Math.abs((player.y + player.height / 2) - (canvas.height - bomb.size));
            const dist = Math.sqrt(distX * distX + distY * distY);
            
            if (dist < 100) { // Player is within blast radius
                // Player loses health
                health = Math.max(0, health - 30);
                
                // Show message about lost health
                message = `Bomb explosion! Health: ${Math.ceil(health)}%`;
                showMessage = true;
                messageTimer = 0;
                
                // Game over if no health left
                if (health <= 0) {
                    gameOver = true;
                }
            }
            
            // Remove the bomb
            bombs.splice(i, 1);
        }
        // Remove bomb if it goes off screen
        else if (bomb.y > canvas.height) {
            bombs.splice(i, 1);
        }
    }
}

// Spawn a new plane
function spawnPlane() {
    // Randomize direction
    plane.direction = Math.random() > 0.5 ? 1 : -1;
    
    // Set starting position based on direction
    if (plane.direction > 0) {
        plane.x = -plane.width - 50;
    } else {
        plane.x = canvas.width + 50;
    }
    
    // Reset plane properties
    plane.active = true;
    plane.hasDroppedBombs = false; // Reset bomb dropping flag
}

// Draw tank and shells
function drawTankAndShells() {
    // Draw tank if active
    if (tank.active) {
        ctx.save();
        
        // Position at the tank's coordinates
        ctx.translate(tank.x, tank.y);
        
        // Flip the tank based on direction
        if (tank.direction > 0) { // Changed from < to > to fix direction
            ctx.scale(-1, 1);
            ctx.translate(-tank.width, 0);
        }
        
        // Draw the tank image
        ctx.drawImage(tankImage, 0, 0, tank.width, tank.height);
        
        ctx.restore();
    }
    
    // Draw second tank if active
    if (tank2.active) {
        ctx.save();
        
        // Position at the tank's coordinates
        ctx.translate(tank2.x, tank2.y);
        
        // Flip the tank based on direction
        if (tank2.direction > 0) { // Changed from < to > to fix direction
            ctx.scale(-1, 1);
            ctx.translate(-tank2.width, 0);
        }
        
        // Draw the tank image
        ctx.drawImage(tankImage, 0, 0, tank2.width, tank2.height);
        
        ctx.restore();
    }
    
    // Draw shells
    for (let i = 0; i < shells.length; i++) {
        const shell = shells[i];
        
        // Save context
        ctx.save();
        
        // Update the shell's rotation if it has rotation properties
        if (shell.rotation !== undefined) {
            shell.rotation += shell.rotationSpeed || 0;
            
            // Add particles for fire trail effect
            if (shell.frameCount % 3 === 0) { // Add particles every 3 frames
                // Add 1-3 particles
                const particleCount = 1 + Math.floor(Math.random() * 3);
                for (let j = 0; j < particleCount; j++) {
                    if (!shell.particles) shell.particles = [];
                    
                    // Calculate random offset from center
                    const offsetX = (Math.random() - 0.5) * shell.size;
                    const offsetY = (Math.random() - 0.5) * shell.size;
                    
                    shell.particles.push({
                        x: shell.x + offsetX,
                        y: shell.y + offsetY,
                        size: 2 + Math.random() * 4,
                        opacity: 0.7 + Math.random() * 0.3,
                        speedX: -Math.cos(shell.angle) * (0.5 + Math.random()),
                        speedY: -Math.sin(shell.angle) * (0.5 + Math.random()),
                        color: Math.random() < 0.7 ? 
                            `hsl(${20 + Math.random() * 20}, 100%, ${50 + Math.random() * 30}%)` : // Orange/red
                            `hsl(${40 + Math.random() * 20}, 100%, ${70 + Math.random() * 30}%)`,  // Yellow
                        life: 20 + Math.random() * 10
                    });
                }
            }
            
            // Update and draw particles
            if (shell.particles && shell.particles.length > 0) {
                for (let j = shell.particles.length - 1; j >= 0; j--) {
                    const particle = shell.particles[j];
                    
                    // Update particle
                    particle.x += particle.speedX;
                    particle.y += particle.speedY;
                    particle.size *= 0.95;
                    particle.opacity *= 0.95;
                    particle.life--;
                    
                    // Draw particle
                    ctx.globalAlpha = particle.opacity;
                    ctx.fillStyle = particle.color;
                    ctx.beginPath();
                    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
                    ctx.fill();
                    
                    // Remove dead particles
                    if (particle.life <= 0 || particle.size < 0.5 || particle.opacity < 0.1) {
                        shell.particles.splice(j, 1);
                    }
                }
            }
            
            // Increment frame counter
            shell.frameCount = (shell.frameCount || 0) + 1;
        }
        
        // Reset global alpha
        ctx.globalAlpha = 1;
        
        // Draw fireball core with gradient
        const gradient = ctx.createRadialGradient(
            shell.x, shell.y, 0,
            shell.x, shell.y, shell.size * 1.5
        );
        gradient.addColorStop(0, 'rgba(255, 255, 200, 0.9)'); // Bright yellow center
        gradient.addColorStop(0.4, 'rgba(255, 120, 0, 0.8)'); // Orange middle
        gradient.addColorStop(1, 'rgba(255, 0, 0, 0.1)'); // Red outer edge
        
        ctx.beginPath();
        ctx.arc(shell.x, shell.y, shell.size * 1.5, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
        
        // Draw inner core
        ctx.beginPath();
        ctx.arc(shell.x, shell.y, shell.size * 0.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 200, 0.9)';
        ctx.fill();
        
        // Draw fire trail with gradient
        const trailGradient = ctx.createLinearGradient(
            shell.x - Math.cos(shell.angle) * 30,
            shell.y - Math.sin(shell.angle) * 30,
            shell.x,
            shell.y
        );
        trailGradient.addColorStop(0, 'rgba(255, 0, 0, 0.1)');
        trailGradient.addColorStop(0.5, 'rgba(255, 120, 0, 0.4)');
        trailGradient.addColorStop(1, 'rgba(255, 200, 0, 0.7)');
        
        ctx.beginPath();
        ctx.moveTo(shell.x, shell.y);
        
        // Create a wavy fire trail
        const trailLength = 30;
        const waveAmplitude = 4;
        const waveFrequency = 0.3;
        
        for (let j = 0; j < trailLength; j++) {
            const distance = j * 1.5;
            const wave = Math.sin((shell.frameCount || 0) * 0.2 + j * waveFrequency) * waveAmplitude;
            
            // Calculate perpendicular vector for wave effect
            const perpX = Math.sin(shell.angle) * wave;
            const perpY = -Math.cos(shell.angle) * wave;
            
            const x = shell.x - Math.cos(shell.angle) * distance + perpX;
            const y = shell.y - Math.sin(shell.angle) * distance + perpY;
            
            ctx.lineTo(x, y);
        }
        
        ctx.lineWidth = shell.size * 1.5;
        ctx.strokeStyle = trailGradient;
        ctx.lineCap = 'round';
        ctx.stroke();
        
        ctx.restore();
    }
}

// Update tank and shells
function updateTankAndShells() {
    // Only handle tank logic if level is 7 or higher
    if (level >= 7) {
        // Update tank spawn timer if not active
        if (!tank.active) {
            if (tank.nextSpawnTime > 0) {
                tank.nextSpawnTime--;
                
                // Show warning when tank is about to appear (3 seconds before)
                if (tank.nextSpawnTime <= 180 && tank.nextSpawnTime > 175 && !tankWarning) {
                    tankWarning = true;
                    tankWarningTimer = 0;
                }
            } else {
                // Spawn tank
                tank.active = true;
                
                // Randomly choose direction (left to right or right to left)
                tank.direction = Math.random() > 0.5 ? 1 : -1;
                
                // Set initial position based on direction
                if (tank.direction > 0) {
                    tank.x = -tank.width;
                } else {
                    tank.x = canvas.width;
                }
                
                // Set y position at bottom of screen with some margin
                tank.y = canvas.height - tank.height - 20;
                
                // Reset cooldown
                tank.cooldown = 120; // Wait 2 seconds before firing
            }
        } else {
            // Move tank
            if (tank.cooldown > 0) {
                // Move onto screen
                tank.x += tank.speed * tank.direction;
                tank.cooldown--;
                
                // Fire when cooldown reaches 0
                if (tank.cooldown === 0) {
                    // Fire shell at player
                    fireShell();
                    
                    // Set cooldown to negative to start exit phase
                    tank.cooldown = -60; // Wait 1 second after firing before leaving
                }
            } else {
                // Exit phase - move off screen
                tank.x -= tank.speed * tank.direction;
                
                // Check if tank has left the screen
                if ((tank.direction > 0 && tank.x < -tank.width) || 
                    (tank.direction < 0 && tank.x > canvas.width)) {
                    tank.active = false;
                    tank.nextSpawnTime = Math.floor(Math.random() * 300) + 300; // 5-10 seconds until next spawn
                    
                    // Check for tank dodger achievement
                    if (shellsDodged >= 3 && !achievementsList.find(a => a.id === 'tank_dodger').unlocked) {
                        unlockAchievement('tank_dodger');
                    }
                    
                    // Reset shells dodged counter
                    shellsDodged = 0;
                }
            }
        }
    }
    
    // Update second tank if level is 10 or higher
    if (level >= 10) {
        // Update tank spawn timer if not active
        if (!tank2.active) {
            if (tank2.nextSpawnTime > 0) {
                tank2.nextSpawnTime--;
                
                // Show warning when tank is about to appear (3 seconds before)
                if (tank2.nextSpawnTime <= 180 && tank2.nextSpawnTime > 175 && !tankWarning) {
                    tankWarning = true;
                    tankWarningTimer = 0;
                }
            } else {
                // Spawn tank
                tank2.active = true;
                
                // Randomly choose direction (left to right or right to left)
                tank2.direction = Math.random() > 0.5 ? 1 : -1;
                
                // Set initial position based on direction
                if (tank2.direction > 0) {
                    tank2.x = -tank2.width;
                } else {
                    tank2.x = canvas.width;
                }
                
                // Set y position at bottom of screen with some margin
                tank2.y = canvas.height - tank2.height - 20;
                
                // Reset cooldown
                tank2.cooldown = 120; // Wait 2 seconds before firing
            }
        } else {
            // Move tank
            if (tank2.cooldown > 0) {
                // Move onto screen
                tank2.x += tank2.speed * tank2.direction;
                tank2.cooldown--;
                
                // Fire when cooldown reaches 0
                if (tank2.cooldown === 0) {
                    // Fire shell at player
                    fireShell2();
                    
                    // Set cooldown to negative to start exit phase
                    tank2.cooldown = -60; // Wait 1 second after firing before leaving
                }
            } else {
                // Exit phase - move off screen
                tank2.x -= tank2.speed * tank2.direction;
                
                // Check if tank has left the screen
                if ((tank2.direction > 0 && tank2.x < -tank2.width) || 
                    (tank2.direction < 0 && tank2.x > canvas.width)) {
                    tank2.active = false;
                    tank2.nextSpawnTime = Math.floor(Math.random() * 300) + 300; // 5-10 seconds until next spawn
                    
                    // Check for tank dodger achievement
                    if (shellsDodged >= 3 && !achievementsList.find(a => a.id === 'tank_dodger').unlocked) {
                        unlockAchievement('tank_dodger');
                    }
                    
                    // Reset shells dodged counter
                    shellsDodged = 0;
                }
            }
        }
    }
    
    // Update shells
    for (let i = shells.length - 1; i >= 0; i--) {
        const shell = shells[i];
        
        // Update shell position
        shell.x += Math.cos(shell.angle) * shell.speed;
        shell.y += Math.sin(shell.angle) * shell.speed;
        
        // Check if shell is off screen
        if (shell.x < -20 || shell.x > canvas.width + 20 || 
            shell.y < -20 || shell.y > canvas.height + 20) {
            shells.splice(i, 1);
            shellsDodged++; // Count as dodged if it goes off screen
            continue;
        }
        
        // Check collision with player
        const playerCenterX = player.x + player.width / 2;
        const playerCenterY = player.y + player.height / 2;
        
        const distance = Math.sqrt(
            Math.pow(playerCenterX - shell.x, 2) + 
            Math.pow(playerCenterY - shell.y, 2)
        );
        
        if (distance < player.width / 3 + shell.size) {
            // Player hit by shell
            health = Math.max(0, health - 35);
            
            // Create explosion at impact
            createExplosion(shell.x, shell.y, shell.size * 2);
            
            // Remove shell
            shells.splice(i, 1);
            
            // Show message
            message = "Hit by dragon fireball! Health: ${Math.ceil(health)}%";
            showMessage = true;
            messageTimer = 0;
            
            // Game over if no health left
            if (health <= 0) {
                gameOver = true;
            }
        }
    }
}

// Fire a shell from the tank
function fireShell() {
    // Calculate angle to player
    const tankCenterX = tank.x + tank.width / 2;
    const tankCenterY = tank.y + tank.height / 3; // Adjust to fire from dragon's mouth
    const playerCenterX = player.x + player.width / 2;
    const playerCenterY = player.y + player.height / 2;
    
    const angle = Math.atan2(
        playerCenterY - tankCenterY,
        playerCenterX - tankCenterX
    );
    
    // Create new fireball
    shells.push({
        x: tankCenterX + Math.cos(angle) * 30, // Start fireball at dragon's mouth
        y: tankCenterY + Math.sin(angle) * 30,
        size: 8, // Slightly larger than before
        speed: 3.0,
        angle: angle,
        // Add fireball properties
        rotation: Math.random() * Math.PI * 2, // Random rotation
        rotationSpeed: 0.1 + Math.random() * 0.2, // Rotation speed
        particles: [], // For particle effects
        frameCount: 0 // Animation frame counter
    });
    
    // Play fire breath sound
    try { playSfx('fire', 1.0); } catch {}
    
    // Show message
    message = "Incoming fireball! Watch out!";
    showMessage = true;
    messageTimer = 0;
}

// Fire a shell from the second tank
function fireShell2() {
    // Calculate angle to player
    const tankCenterX = tank2.x + tank2.width / 2;
    const tankCenterY = tank2.y + tank2.height / 3; // Adjust to fire from dragon's mouth
    const playerCenterX = player.x + player.width / 2;
    const playerCenterY = player.y + player.height / 2;
    
    const angle = Math.atan2(
        playerCenterY - tankCenterY,
        playerCenterX - tankCenterX
    );
    
    // Create new fireball
    shells.push({
        x: tankCenterX + Math.cos(angle) * 30, // Start fireball at dragon's mouth
        y: tankCenterY + Math.sin(angle) * 30,
        size: 8, // Slightly larger than before
        speed: 3.5,
        angle: angle,
        // Add fireball properties
        rotation: Math.random() * Math.PI * 2, // Random rotation
        rotationSpeed: 0.1 + Math.random() * 0.2, // Rotation speed
        particles: [], // For particle effects
        frameCount: 0 // Animation frame counter
    });
    
    // Play fire breath sound
    try { playSfx('fire', 1.0); } catch {}
    
    // Show message
    message = "Incoming fireball! Watch out!";
    showMessage = true;
    messageTimer = 0;
}

// Unlock achievement
function unlockAchievement(id) {
    const achievement = achievementsList.find(a => a.id === id);
    
    if (achievement && !achievement.unlocked) {
        achievement.unlocked = true;
        
        achievements.push(achievement);
        
        showAchievement = true;
        achievementTimer = 0;
        currentAchievement = achievement;
        
        saveAchievements();
    }
}

// Save achievements to localStorage
function saveAchievements() {
    const unlockedIds = achievements.map(a => a.id);
    localStorage.setItem('dontSmashAchievements', JSON.stringify(unlockedIds));
}

// Load achievements from localStorage
function loadAchievements() {
    const savedAchievements = localStorage.getItem('dontSmashAchievements');
    
    if (savedAchievements) {
        const unlockedIds = JSON.parse(savedAchievements);
        
        unlockedIds.forEach(id => {
            const achievement = achievementsList.find(a => a.id === id);
            if (achievement) {
                achievement.unlocked = true;
                achievements.push(achievement);
            }
        });
    }
}

// Check for achievements
function checkAchievements() {
    achievementsList.forEach(achievement => {
        if (achievement.unlocked) return;
        
        if (achievement.condition && achievement.condition()) {
            unlockAchievement(achievement.id);
        }
    });
}

// Handle powerup collection for achievement tracking
function collectPowerup(type) {
    powerupsCollected.add(type);
    
    if (powerupsCollected.size >= 5 && !achievementsList.find(a => a.id === 'powerup_collector').unlocked) {
        unlockAchievement('powerup_collector');
    }
}

// Draw achievement notification
function drawAchievement() {
    if (showAchievement && currentAchievement) {
        const width = 300;
        const height = 80;
        const x = (canvas.width - width) / 2;
        const y = 100;
        
        const pulse = Math.sin(achievementTimer * 0.1) * 0.2 + 0.8;
        
        ctx.save();
        
        ctx.fillStyle = 'rgba(0, 0, 0, ' + pulse * 0.8 + ')';
        ctx.fillRect(x, y, width * pulse, height);
        
        if (pulse === 1) {
            ctx.fillStyle = '#FFD700';
            ctx.font = '20px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('Achievement Unlocked!', x + 20, y + 25);
            
            ctx.font = '16px Arial';
            ctx.fillStyle = 'white';
            ctx.fillText(`${currentAchievement.emoji} ${currentAchievement.title}`, x + 20, y + 50);
            ctx.fillText(currentAchievement.description, x + 20, y + 70);
        }
        
        ctx.restore();
        
        achievementTimer++;
        
        if (achievementTimer > 240) {
            showAchievement = false;
            achievementTimer = 0;
            currentAchievement = null;
        }
    }
}

// Draw tank warning
function drawTankWarning() {
    if (tankWarning) {
        const width = 300;
        const height = 60;
        const x = (canvas.width - width) / 2;
        const y = canvas.height / 2 - height / 2;
        
        const pulse = Math.sin(tankWarningTimer * 0.1) * 0.2 + 0.8;
        
        ctx.save();
        
        ctx.fillStyle = 'rgba(255, 0, 0, ' + pulse * 0.8 + ')';
        ctx.fillRect(x, y, width, height);
        
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, width, height);
        
        ctx.fillStyle = 'white';
        ctx.font = 'bold 24px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('🚨 DRAGON APPROACHING! 🚨', canvas.width / 2, y + 35);
        ctx.textAlign = 'left';
        
        ctx.restore();
        
        tankWarningTimer++;
        
        if (tankWarningTimer > 180) {
            tankWarning = false;
            tankWarningTimer = 0;
        }
    }
}

// Main game loop
function gameLoop() {
    // Request next frame
    animationId = requestAnimationFrame(gameLoop);
    
    if (gameState === "intro") {
        // Update and draw intro screen
        updateIntroScreen();
        drawIntroScreen();
    } else if (gameState === "victory") {
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Update and draw victory screen
        updateVictoryFireworks();
        drawVictoryScreen(ctx);
    } else if (!gameOver) {
        // Check for boss fight at level 11
        if (level === 11) {
            checkBossFight();
        }
        
        // Update game state
        if (!bossActive) {
            update();
            updatePlaneAndBombs(); // Update plane and bombs for level 5+
            updateTankAndShells();
        } else {
            // During boss fight, still update player movement
            updatePlayer();
            updateJumpPhysics(); // Enable jumping during boss fight
            updateBossFight();
            updateBossFireballs();
            checkBossFireballCollisions();
        }
        updateExplosions(); // Always update explosions
        
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Draw game elements
        drawBackground();
        drawSplats();
        drawPlayer();
        
        // Only draw regular game elements if boss is not active
        if (!bossActive) {
            drawFruits();
            drawPowerups();
            drawPowerupIndicators();
            drawBalloon();
            drawSafetyNet();
            drawPlaneAndBombs();
            drawTankAndShells();
        } else {
            // Draw boss elements
            drawBoss(ctx);
            drawBossFireballs(ctx);
        }
        
        drawExplosions();
        drawGameInfo();
        drawMessage();
        drawPowerupAnnouncement();
        drawAchievement();
        
        // Only show tank warning if boss is not active
        if (!bossActive) {
            drawTankWarning();
        }
        
        // Draw boss warning last so it's on top of everything else
        if (bossActive) {
            drawBossWarning(ctx);
        }
    } else {
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Draw background
        drawBackground();
        
        // Draw game over screen
        drawGameOver();
    }
}

// Space key handler for restarting game
function spaceKeyHandler(e) {
    if (e.code === 'Space') {
        if (gameOver) {
            console.log("Space pressed, resetting game");
            resetGame();
        } else if (gameState === "victory") {
            console.log("Space pressed after victory, resetting game");
            
            // Stop victory fireworks sound if it exists
            if (typeof victoryFireworksSound !== 'undefined') {
                victoryFireworksSound.pause();
                victoryFireworksSound.currentTime = 0;
            }
            
            resetGame();
            gameState = "intro"; // Go back to intro screen instead of regular gameplay
        }
    }
}

// Reset game
function resetGame() {
    score = 0;
    scoreElement.textContent = score;
    level = 1; 
    console.log("Reset game - level set to:", level);
    health = 100;
    gameOver = false;
    fruitsCaught = 0;
    fruitsToNextLevel = 10;
    consecutiveCatches = 0;
    balloonBounces = 0; // Reset balloon bounce count
    
    fruits.length = 0;
    splats.length = 0;
    bombs.length = 0;
    explosions.length = 0;
    shells.length = 0;
    powerups.length = 0;
    
    activePowerups.speed = false;
    activePowerups.bigBasket = false;
    activePowerups.fly = false;
    activePowerups.net = false;
    activePowerups.slowFruit = false;
    activePowerups.healthPill = false;
    
    powerupTimers.speed = 0;
    powerupTimers.bigBasket = 0;
    powerupTimers.fly = 0;
    powerupTimers.net = 0;
    powerupTimers.slowFruit = 0;
    powerupTimers.healthPill = 0;
    
    plane.active = false;
    plane.nextSpawnTime = 300;
    
    tank.active = false;
    tank.nextSpawnTime = 600;
    tank2.active = false;
    tank2.nextSpawnTime = 600;
    
    player.x = canvas.width / 2 - 60;
    player.y = canvas.height - 160; // Position Boozy vertically
    player.speed = player.originalSpeed;
    player.isJumping = false;
    player.jumpVelocity = 0;
    
    gameState = "playing";
    
    spawnFruit();
    
    // Ensure background music is playing
    playBackgroundMusic();

    // Ensure flying sound is stopped on reset
    try { soundFlying.pause(); soundFlying.currentTime = 0; } catch {}

    // Detach any game over tap listeners
    detachGameOverTap();
}

// Draw game over screen
function drawGameOver() {
    // Semi-transparent overlay
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Regular game over screen with boozy image on the left
    const imgWidth = 300;
    const imgHeight = 300;
    const imgX = 50; // Position image on the left side
    const imgY = 150; // Center vertically a bit more

    if (gameOverImage.complete) {
        ctx.drawImage(gameOverImage, imgX, imgY, imgWidth, imgHeight);
    }

    // Game over text on the right side
    const textX = imgX + imgWidth + 100; // Position text to the right of the image
    ctx.fillStyle = '#FF0000';
    ctx.font = 'bold 48px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('GAME OVER', textX, 100);

    // Score & level
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '36px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(`Final Score: ${score}`, textX, 160);
    ctx.fillText(`Level: ${level}`, textX, 210);

    // Play again prompt (mobile-friendly)
    ctx.fillStyle = '#FFFF00';
    ctx.font = '24px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Tap the screen to play again', canvas.width / 2, canvas.height - 50);

    // Attach tap-to-restart
    attachGameOverTap();
}

// Leaderboard UI removed

// Leaderboard UI removed

// Draw background
function drawBackground() {
    if (backgroundImage.complete) {
        ctx.drawImage(backgroundImage, 0, 0, canvas.width, canvas.height);
    } else {
        // Fallback gradient background if image isn't loaded yet
        const bgGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        bgGradient.addColorStop(0, '#1a2980');
        bgGradient.addColorStop(1, '#26d0ce');
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

// Draw splats
function drawSplats() {
    for (let i = 0; i < splats.length; i++) {
        const splat = splats[i];
        
        ctx.save();
        
        const progress = 1 - splat.timer / 180;
        const scaleX = 2.0 + (1.0 * progress);
        const scaleY = 0.6 - (0.3 * progress);
        
        ctx.translate(splat.x + splat.size / 2, splat.y);
        ctx.scale(scaleX, scaleY);
        
        ctx.globalAlpha = Math.min(1, splat.timer / 60);
        
        ctx.font = `${splat.size * 1.2}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(splat.emoji, 0, 0);
        
        ctx.restore();
        
        if (splat.timer > 60) {
            ctx.save();
            
            const splatCount = 5 + Math.floor(Math.random() * 3);
            const splatEmojis = ['💥', '🔥', '💦', '🌪️', '💨', '🌫️', '🌬️', '💧'];
            
            const splatEmoji = '💥';
            
            for (let j = 0; j < splatCount; j++) {
                const angle = Math.random() * Math.PI * 2;
                const distance = splat.size * (0.8 + Math.random() * 1.2);
                const x = splat.x + splat.size/2 + Math.cos(angle) * distance;
                const y = splat.y + Math.sin(angle) * distance * 0.3;
                
                const particleSize = splat.size * (0.2 + Math.random() * 0.3);
                
                ctx.globalAlpha = 0.7 * Math.min(1, splat.timer / 60);
                ctx.font = `${particleSize}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                
                ctx.fillText(splatEmoji, x, y);
            }
            
            ctx.restore();
        }
        
        splat.timer--;
        
        if (splat.timer <= 0) {
            splats.splice(i, 1);
            i--;
        }
    }
}

// Draw celebration message
function drawMessage() {
    if (showMessage) {
        ctx.save();
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(player.x - 17, player.y - 47, 150, 40);
        
        const messageGradient = ctx.createLinearGradient(
            player.x - 20, player.y - 50,
            player.x - 20, player.y - 10
        );
        messageGradient.addColorStop(0, 'rgba(30, 30, 30, 0.8)');
        messageGradient.addColorStop(1, 'rgba(0, 0, 0, 0.8)');
        
        ctx.beginPath();
        roundedRect(ctx, player.x - 20, player.y - 50, 150, 40, 5);
        ctx.fillStyle = messageGradient;
        ctx.fill();
        
        ctx.beginPath();
        ctx.moveTo(player.x - 20 + 5, player.y - 50 + 2);
        ctx.lineTo(player.x - 20 + 150 - 5, player.y - 50 + 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(message, player.x + 56, player.y - 24);
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(message, player.x + 55, player.y - 25);
        
        ctx.restore();
    }
}

// Draw game info (score, level)
function drawGameInfo() {
    // Level display (top left)
    const levelGradient = ctx.createLinearGradient(10, 10, 120, 40);
    levelGradient.addColorStop(0, 'rgba(50, 50, 150, 0.3)');
    levelGradient.addColorStop(1, 'rgba(50, 50, 150, 0.6)');
    
    ctx.beginPath();
    roundedRect(ctx, 10, 10, 120, 30, 5);
    ctx.fillStyle = levelGradient;
    ctx.fill();
    
    ctx.beginPath();
    ctx.moveTo(10 + 5, 11);
    ctx.lineTo(10 + 120 - 5, 11);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.font = '20px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(`Level: ${level}`, 21, 31);
    
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`Level: ${level}`, 20, 30);
    
    // Score display (top right)
    const scoreGradient = ctx.createLinearGradient(canvas.width - 170, 10, canvas.width - 10, 40);
    scoreGradient.addColorStop(0, 'rgba(50, 150, 50, 0.3)');
    scoreGradient.addColorStop(1, 'rgba(50, 150, 50, 0.6)');
    
    ctx.beginPath();
    roundedRect(ctx, canvas.width - 170, 10, 160, 30, 5);
    ctx.fillStyle = scoreGradient;
    ctx.fill();
    
    ctx.beginPath();
    ctx.moveTo(canvas.width - 170 + 5, 11);
    ctx.lineTo(canvas.width - 10 - 5, 11);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'right';
    ctx.fillText(`Score: ${score}`, canvas.width - 71, 31);
    
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`Score: ${score}`, canvas.width - 70, 30);
    
    // Health Bar display
    // Container for health bar
    ctx.beginPath();
    roundedRect(ctx, 10, 40, 200, 30, 5);
    ctx.fillStyle = 'rgba(50, 50, 50, 0.5)';
    ctx.fill();
    
    // Health bar fill - changes color based on health level
    let healthColor;
    if (health > 70) {
        healthColor = 'rgba(0, 255, 0, 0.8)'; // Green for high health
    } else if (health > 30) {
        healthColor = 'rgba(255, 255, 0, 0.8)'; // Yellow for medium health
    } else {
        healthColor = 'rgba(255, 0, 0, 0.8)'; // Red for low health
    }
    
    // Draw the actual health bar
    ctx.beginPath();
    roundedRect(ctx, 10, 40, (health / 100) * 200, 30, 5);
    ctx.fillStyle = healthColor;
    ctx.fill();
    
    // Add a highlight to the top edge
    ctx.beginPath();
    ctx.moveTo(10 + 5, 41);
    ctx.lineTo(10 + (health / 100) * 200 - 5, 41);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(`Health: ${Math.ceil(health)}%`, 21, 61);
    
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`Health: ${health}%`, 20, 60);
    
    // Balloon Bounces display (if applicable)
    if (balloonBounces > 0) {
        const bounceGradient = ctx.createLinearGradient(10, 80, 220, 110);
        bounceGradient.addColorStop(0, 'rgba(255, 105, 180, 0.3)');
        bounceGradient.addColorStop(1, 'rgba(255, 105, 180, 0.6)');
        
        ctx.beginPath();
        roundedRect(ctx, 10, 80, 220, 30, 5);
        ctx.fillStyle = bounceGradient;
        ctx.fill();
        
        ctx.beginPath();
        ctx.moveTo(10 + 5, 81);
        ctx.lineTo(10 + 220 - 5, 81);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = '20px Arial';
        ctx.textAlign = 'left';
        ctx.fillText(`Balloon Bounces: ${balloonBounces}`, 21, 101);
        
        ctx.fillStyle = '#FF69B4';
        ctx.fillText(`Balloon Bounces: ${balloonBounces}`, 20, 100);
    }
}

// Draw powerup announcement
function drawPowerupAnnouncement() {
    if (showPowerupAnnouncement) {
        ctx.save();
        
        const pulseScale = 1 + Math.sin(powerupAnnouncementTimer * 0.2) * 0.05;
        
        const announcementGradient = ctx.createRadialGradient(
            canvas.width/2, canvas.height/2, 0,
            canvas.width/2, canvas.height/2, 200 * pulseScale
        );
        announcementGradient.addColorStop(0, 'rgba(50, 50, 150, 0.7)');
        announcementGradient.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
        
        ctx.beginPath();
        roundedRect(
            ctx, 
            canvas.width/2 - 200 * pulseScale, 
            canvas.height/2 - 50 * pulseScale, 
            400 * pulseScale, 
            100 * pulseScale, 
            10
        );
        ctx.fillStyle = announcementGradient;
        ctx.fill();
        
        ctx.beginPath();
        ctx.moveTo(canvas.width/2 - 200 * pulseScale + 10, canvas.height/2 - 50 * pulseScale + 2);
        ctx.lineTo(canvas.width/2 + 200 * pulseScale - 10, canvas.height/2 - 50 * pulseScale + 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.font = `bold ${36 * pulseScale}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(powerupAnnouncementText, canvas.width/2 + 2, canvas.height/2 + 2);
        
        const textGradient = ctx.createLinearGradient(
            canvas.width/2 - 150, 
            canvas.height/2 - 20,
            canvas.width/2 + 150, 
            canvas.height/2 + 20
        );
        textGradient.addColorStop(0, '#FFFFFF');
        textGradient.addColorStop(0.5, '#FFFF00');
        textGradient.addColorStop(1, '#FFFFFF');
        
        ctx.fillStyle = textGradient;
        ctx.fillText(powerupAnnouncementText, canvas.width/2, canvas.height/2);
        
        ctx.shadowColor = 'rgba(255, 255, 0, 0.5)';
        ctx.shadowBlur = 10 * pulseScale;
        ctx.fillText(powerupAnnouncementText, canvas.width/2, canvas.height/2);
        ctx.shadowBlur = 0;
        
        ctx.restore();
        
        powerupAnnouncementTimer++;
        
        if (powerupAnnouncementTimer >= POWERUP_ANNOUNCEMENT_DURATION) {
            showPowerupAnnouncement = false;
            powerupAnnouncementTimer = 0;
        }
    }
}

// Helper functions for color manipulation
function getLighterColor(hexColor) {
    let r = parseInt(hexColor.substr(1, 2), 16);
    let g = parseInt(hexColor.substr(3, 2), 16);
    let b = parseInt(hexColor.substr(5, 2), 16);
    
    r = Math.min(255, r + 70);
    g = Math.min(255, g + 70);
    b = Math.min(255, b + 70);
    
    return `rgb(${r}, ${g}, ${b})`;
}

function getDarkerColor(hexColor) {
    let r = parseInt(hexColor.substr(1, 2), 16);
    let g = parseInt(hexColor.substr(3, 2), 16);
    let b = parseInt(hexColor.substr(5, 2), 16);
    
    r = Math.max(0, r - 50);
    g = Math.max(0, g - 50);
    b = Math.max(0, b - 50);
    
    return `rgb(${r}, ${g}, ${b})`;
}

// Initials input removed (leaderboard removed)

// Initialize game
window.onload = function() {
    loadAchievements();
    
    resetBalloons();
    
    document.addEventListener('keydown', keyDownHandler);
    document.addEventListener('keyup', keyUpHandler);
    document.addEventListener('keydown', spaceKeyHandler);
    // no initials input handler (leaderboard removed)
    
    // Do not auto-play HTMLAudio intro; WebAudio music starts on first tap
    
    gameLoop();
};