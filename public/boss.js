// Cerberdragon Boss Fight for Don't Smash The Fruit
// This file contains all the code for the Level 11 boss fight

// Boss variables
let bossActive = false;
let bossPhase = 0; // 0 = not started, 1-3 = phases
let bossPhaseStartTime = 0;
let bossPhaseElapsedTime = 0;
let bossWarningShown = false;
let bossDefeated = false;
let bossDirection = 1; // 1 = right, -1 = left
let bossPosition = { x: -300, y: 70 }; // Start off-screen and higher up
let bossSpeed = 1;
let bossFireballs = [];
let bossHeads = [
    { offsetX: -20, offsetY: 40, cooldown: 0, lastFireTime: 0 },  // Left head
    { offsetX: 0, offsetY: 35, cooldown: 0, lastFireTime: 0 },   // Middle head
    { offsetX: 80, offsetY: 40, cooldown: 0, lastFireTime: 0 }    // Right head
];

// Boss sounds
let bossMusicPhase1 = new Audio('sounds/dragon_boss_phase_1.mp3');
let bossMusicPhase2 = new Audio('sounds/dragon_boss_phase_2.mp3');
let bossMusicPhase3 = new Audio('sounds/dragon_boss_phase_3.mp3');
let victoryFireworksSound = new Audio('sounds/fireworks.mp3');

// Set up looping for boss music
bossMusicPhase1.loop = true;
bossMusicPhase2.loop = true;
bossMusicPhase3.loop = true;

// Set up looping for victory fireworks sound
victoryFireworksSound.loop = true;
victoryFireworksSound.volume = 0.5;

// Boss image
let bossImage = new Image();
bossImage.src = 'images/cerberdragon.png';

// Phase durations in milliseconds
const PHASE_1_DURATION = 69000; // 1 minute and 9 seconds
const PHASE_2_DURATION = 37000; // 37 seconds
const PHASE_3_DURATION = 45000; // 45 seconds

// Check if level 11 is reached to start boss fight
function checkBossFight() {
    if (level === 11 && !bossActive && !bossDefeated) {
        startBossFight();
    }
}

// Start the boss fight
function startBossFight() {
    // Clear existing game elements
    fruits.length = 0;
    bombs.length = 0;
    powerups.length = 0;
    shells.length = 0;
    
    // Deactivate regular enemies
    plane.active = false;
    tank.active = false;
    tank2.active = false;
    
    // Reset any ongoing spawns
    clearTimeout(plane.nextSpawnTimer);
    clearTimeout(tank.nextShellTimer);
    clearTimeout(tank2.nextShellTimer);
    
    // Set boss as active
    bossActive = true;
    bossWarningShown = true; // Start with warning shown
    bossPhase = 0; // Will be set to 1 after warning
    
    // Position boss off-screen
    if (Math.random() > 0.5) {
        // Start from left
        bossPosition.x = -300;
        bossDirection = 1;
    } else {
        // Start from right
        bossPosition.x = canvas.width + 300;
        bossDirection = -1;
    }
    
    // After 7 seconds, start phase 1
    setTimeout(() => {
        bossWarningShown = false;
        startBossPhase(1);
    }, 7000);
}

// Show boss warning - this function is now just for compatibility
function showBossWarning() {
    // This function is kept for compatibility but no longer needed
    // as the warning is now shown directly in startBossFight
}

// Start a specific boss phase
function startBossPhase(phase) {
    bossPhase = phase;
    bossPhaseStartTime = Date.now();
    bossFireballs = []; // Clear any existing fireballs
    
    // Stop all music
    backgroundMusic.pause();
    bossMusicPhase1.pause();
    bossMusicPhase2.pause();
    bossMusicPhase3.pause();
    
    // Start appropriate music
    if (phase === 1) {
        bossMusicPhase1.currentTime = 0;
        bossMusicPhase1.play().catch(e => console.log("Boss music play error:", e));
    } else if (phase === 2) {
        bossMusicPhase2.currentTime = 0;
        bossMusicPhase2.play().catch(e => console.log("Boss music play error:", e));
    } else if (phase === 3) {
        bossMusicPhase3.currentTime = 0;
        bossMusicPhase3.play().catch(e => console.log("Boss music play error:", e));
    }
}

// Update boss fight
function updateBossFight() {
    if (!bossActive) return;
    
    // If showing warning, don't update boss yet
    if (bossWarningShown) return;
    
    // Update boss position
    if (bossPhase > 0) {
        // Move boss into screen if not fully visible
        if ((bossDirection === 1 && bossPosition.x < 100) || 
            (bossDirection === -1 && bossPosition.x > canvas.width - 400)) {
            bossPosition.x += bossDirection * bossSpeed;
        } else {
            // Different movement patterns based on phase
            if (bossPhase === 2) {
                // In Phase 2, try to position above the player for raining fireballs
                const targetX = playerCenterX - 100; // Offset to center dragon above player
                
                // Move towards player's X position
                if (bossPosition.x < targetX - 50) {
                    bossPosition.x += bossSpeed;
                } else if (bossPosition.x > targetX + 50) {
                    bossPosition.x -= bossSpeed;
                }
                
                // Still maintain some vertical movement
                bossPosition.y = 70 + Math.sin(Date.now() / 1000) * 20;
            } else {
                // Phase 1 and 3: Normal movement pattern
                // Once in position, move slightly up and down
                bossPosition.y = 70 + Math.sin(Date.now() / 1000) * 30;
                
                // Occasionally change direction
                if (Math.random() < 0.005) {
                    bossDirection *= -1;
                }
                
                // Keep boss within bounds
                if (bossPosition.x < 50) {
                    bossDirection = 1;
                } else if (bossPosition.x > canvas.width - 350) {
                    bossDirection = -1;
                }
                
                // Slow movement when in screen
                bossPosition.x += bossDirection * (bossSpeed / 2);
            }
        }
        
        // Update phase elapsed time
        bossPhaseElapsedTime = Date.now() - bossPhaseStartTime;
        
        // Check for phase transitions
        if (bossPhase === 1 && bossPhaseElapsedTime >= PHASE_1_DURATION) {
            startBossPhase(2);
        } else if (bossPhase === 2 && bossPhaseElapsedTime >= PHASE_2_DURATION) {
            startBossPhase(3);
        } else if (bossPhase === 3 && bossPhaseElapsedTime >= PHASE_3_DURATION) {
            endBossFight(true); // Player survived, victory!
        }
        
        // Handle boss attacks based on current phase
        // Only attack if boss is fully on screen
        const isFullyOnScreen = (bossDirection === 1 && bossPosition.x >= 100) || 
                               (bossDirection === -1 && bossPosition.x <= canvas.width - 400);
        if (isFullyOnScreen) {
            handleBossAttacks();
        }
    }
    
    // Update boss fireballs
    updateBossFireballs();
    
    // Check for collisions with player
    checkBossFireballCollisions();
}

// Handle boss attacks based on current phase
function handleBossAttacks() {
    const now = Date.now();
    
    if (bossPhase === 1) {
        // Phase 1: Direct fireballs from each head in sequence
        bossHeads.forEach((head, index) => {
            if (now - head.lastFireTime > head.cooldown) {
                // Fire directly at player
                fireDirectFireball(head, index);
                
                // Set cooldown between 1000-2000ms
                head.cooldown = 1000 + Math.random() * 1200;
                head.lastFireTime = now;
            }
        });
    } 
    else if (bossPhase === 2) {
        // Phase 2: Fireballs shot upward that rain down
        bossHeads.forEach((head, index) => {
            if (now - head.lastFireTime > head.cooldown) {
                // Fire upward for raining effect
                fireUpwardFireball(head, index);
                
                // Longer cooldown for phase 2
                head.cooldown = 3000 + Math.random() * 1500;
                head.lastFireTime = now;
            }
        });
    }
    else if (bossPhase === 3) {
        // Phase 3: Mix of direct and upward fireballs
        bossHeads.forEach((head, index) => {
            if (now - head.lastFireTime > head.cooldown) {
                // Randomly choose attack type
                if (Math.random() < 0.5) {
                    fireDirectFireball(head, index);
                } else {
                    fireUpwardFireball(head, index);
                }
                
                // Increased cooldown for phase 3 (50% slower rate of fire)
                head.cooldown = 2000 + Math.random() * 1200;
                head.lastFireTime = now;
            }
        });
    }
}

// Fire a fireball directly at the player
function fireDirectFireball(head, headIndex) {
    const headX = bossPosition.x + head.offsetX;
    const headY = bossPosition.y + head.offsetY;
    
    // Calculate angle to player
    const angle = Math.atan2(
        playerCenterY - headY,
        playerCenterX - headX
    );
    
    // Create fireball with properties
    bossFireballs.push({
        x: headX,
        y: headY,
        size: 8,
        speed: (1 + (bossPhase * 0.125)), // Reduced speed by another 50%
        angle: angle,
        type: 'direct',
        rotation: 0,
        rotationSpeed: (Math.random() - 0.5) * 0.2,
        particles: [],
        headIndex: headIndex
    });
    
    // Play fire sound
    const fireSound = new Audio('sounds/fire_breath.mp3');
    fireSound.volume = 0.4;
    fireSound.play().catch(e => console.log("Fire sound error:", e));
}

// Fire a fireball upward that will rain down
function fireUpwardFireball(head, headIndex) {
    const headX = bossPosition.x + head.offsetX;
    const headY = bossPosition.y + head.offsetY;
    
    // Calculate angle to target player's future position
    // Get player's current position
    const playerX = playerCenterX;
    
    // Calculate a target position that leads the player slightly based on their movement
    let targetX = playerX;
    
    // Add some prediction based on player movement
    if (rightPressed && !leftPressed) {
        // Player moving right, aim ahead of them
        targetX += 100 + Math.random() * 50;
    } else if (leftPressed && !rightPressed) {
        // Player moving left, aim ahead of them
        targetX -= 100 + Math.random() * 50;
    } else {
        // Add slight randomness when player is stationary
        targetX += (Math.random() - 0.5) * 100;
    }
    
    // Keep target within screen bounds
    targetX = Math.max(50, Math.min(canvas.width - 50, targetX));
    
    // Calculate horizontal distance to target
    const dx = targetX - headX;
    
    // Calculate base angle (upward)
    let angle;
    
    if (bossPhase === 2) {
        // In Phase 2, more accurate targeting (narrower angle range)
        // Adjust angle based on player position relative to head
        if (dx > 0) {
            // Player is to the right of the head
            angle = (Math.random() * (Math.PI / 6) + Math.PI / 3) * -1; // -60 to -90 degrees
        } else {
            // Player is to the left of the head
            angle = (Math.random() * (Math.PI / 6) + Math.PI / 2) * -1; // -90 to -120 degrees
        }
        
        // Adjust angle to aim more toward player
        if (Math.abs(dx) > 100) {
            // If player is far to the side, adjust angle more
            angle += (dx / Math.abs(dx)) * (Math.PI / 12); // Adjust by up to 15 degrees
        }
    } else {
        // In Phase 3, slightly less accurate (wider angle range)
        // Random upward angle between 60 and 120 degrees (in radians)
        angle = (Math.random() * (Math.PI / 3) + Math.PI / 3) * -1;
        
        // Slight adjustment toward player
        if (Math.abs(dx) > 150) {
            angle += (dx / Math.abs(dx)) * (Math.PI / 18); // Adjust by up to 10 degrees
        }
    }
    
    // Create fireball with properties
    bossFireballs.push({
        x: headX,
        y: headY,
        size: 10,
        speed: (1.25 + (bossPhase * 0.125)), // Reduced speed by another 50%
        angle: angle,
        type: 'rain',
        rotation: 0,
        rotationSpeed: (Math.random() - 0.5) * 0.2,
        particles: [],
        headIndex: headIndex,
        fallingDown: false,
        peakY: 0,
        targetX: targetX, // Store target X for potential future adjustments
        homingStrength: (bossPhase === 2) ? 0.03 : 0.02, // Phase 2 homes slightly more
        homingDelay: 15 // Wait a bit before homing for visual effect
    });
    
    // Play fire sound
    const fireSound = new Audio('sounds/fire_breath.mp3');
    fireSound.volume = 0.4;
    fireSound.play().catch(e => console.log("Fire sound error:", e));
}

// Update boss fireballs
function updateBossFireballs() {
    for (let i = bossFireballs.length - 1; i >= 0; i--) {
        const fireball = bossFireballs[i];
        
        // Update rotation
        fireball.rotation += fireball.rotationSpeed;
        
        // Update position based on type
        if (fireball.type === 'direct') {
            // Direct fireballs move straight
            fireball.x += Math.cos(fireball.angle) * fireball.speed;
            fireball.y += Math.sin(fireball.angle) * fireball.speed;
        } else if (fireball.type === 'rain') {
            if (!fireball.fallingDown) {
                // Moving upward
                fireball.x += Math.cos(fireball.angle) * fireball.speed;
                fireball.y += Math.sin(fireball.angle) * fireball.speed;
                
                // Check if reached peak (when y velocity becomes very small)
                if (fireball.y < 50 || Math.abs(Math.sin(fireball.angle) * fireball.speed) < 0.5) {
                    fireball.fallingDown = true;
                    fireball.peakY = fireball.y;
                    fireball.speed *= 1.2; // Increase speed when falling
                    
                    // Initialize homing properties - much weaker now
                    fireball.homingStrength = (bossPhase === 2) ? 0.03 : 0.02; // Phase 2 homes slightly more
                    fireball.homingDelay = 15; // Wait a bit before homing for visual effect
                    
                    // Set initial falling angle (mostly downward with slight bias toward player)
                    const playerOffset = playerCenterX - fireball.x;
                    // Bias angle slightly toward player but keep mostly downward
                    fireball.angle = Math.PI / 2 + (playerOffset / Math.abs(playerOffset || 1)) * (Math.random() * 0.2);
                }
            } else {
                // Falling down
                if (fireball.homingDelay > 0) {
                    // Initial fall before homing kicks in - mostly gravity
                    fireball.homingDelay--;
                    
                    // Add more gravity influence - accelerate downward
                    fireball.angle = Math.PI / 2 + (Math.random() - 0.5) * 0.1; // Almost straight down
                    fireball.speed += 0.02; // Accelerate due to gravity
                } else {
                    // Calculate direction to player
                    const dx = playerCenterX - fireball.x;
                    const dy = playerCenterY - fireball.y;
                    
                    // Calculate target angle with MUCH stronger gravity influence
                    // This will make the fireball primarily fall downward with only slight homing
                    const gravityInfluence = 0.7; // 70% gravity, 30% homing (was 85% gravity)
                    const homingAngle = Math.atan2(dy, dx);
                    const gravityAngle = Math.PI / 2; // Straight down
                    
                    // Blend between gravity and homing
                    const targetAngle = (gravityAngle * gravityInfluence) + (homingAngle * (1 - gravityInfluence));
                    
                    // Apply very gentle homing
                    let angleDiff = targetAngle - fireball.angle;
                    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
                    
                    // Apply minimal homing effect
                    fireball.angle += angleDiff * fireball.homingStrength;
                    
                    // Add gravity acceleration
                    fireball.speed += 0.03; // Continue accelerating
                    
                    // Ensure the fireball is still mostly falling downward
                    // Constrain to mostly downward angles (within 40 degrees of vertical)
                    const maxAngleDeviation = Math.PI / 4.5; // ~40 degrees (was 30 degrees)
                    fireball.angle = Math.max(Math.PI / 2 - maxAngleDeviation, 
                                            Math.min(Math.PI / 2 + maxAngleDeviation, fireball.angle));
                }
                
                // Move fireball based on current angle
                fireball.x += Math.cos(fireball.angle) * fireball.speed;
                fireball.y += Math.sin(fireball.angle) * fireball.speed;
            }
        }
        
        // Create particles for fire trail effect
        if (Math.random() < 0.3) {
            fireball.particles.push({
                x: fireball.x,
                y: fireball.y,
                size: fireball.size * (0.3 + Math.random() * 0.3),
                alpha: 0.7 + Math.random() * 0.3,
                speed: 0.5 + Math.random() * 0.5,
                angle: Math.random() * Math.PI * 2,
                life: 30 + Math.random() * 20
            });
        }
        
        // Update particles
        for (let j = fireball.particles.length - 1; j >= 0; j--) {
            const particle = fireball.particles[j];
            
            // Move particle
            particle.x += Math.cos(particle.angle) * particle.speed;
            particle.y += Math.sin(particle.angle) * particle.speed;
            
            // Reduce alpha and size
            particle.alpha -= 0.02;
            particle.size *= 0.97;
            particle.life--;
            
            // Remove dead particles
            if (particle.alpha <= 0 || particle.size <= 0.5 || particle.life <= 0) {
                fireball.particles.splice(j, 1);
            }
        }
        
        // Remove fireballs that are off-screen
        if (fireball.x < -50 || fireball.x > canvas.width + 50 || 
            fireball.y < -50 || fireball.y > canvas.height + 50) {
            bossFireballs.splice(i, 1);
        }
    }
}

// Check for collisions between boss fireballs and player
function checkBossFireballCollisions() {
    // Don't check collisions if warning is being shown
    if (bossWarningShown) return;
    
    for (let i = bossFireballs.length - 1; i >= 0; i--) {
        const fireball = bossFireballs[i];
        
        // Calculate distance between fireball and player
        const dx = fireball.x - playerCenterX;
        const dy = fireball.y - playerCenterY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Check for collision (using combined radius)
        if (distance < fireball.size + player.width / 2) {
            // Player hit by fireball
            health -= 15; // Reduce health
            
            // Create explosion at impact
            createExplosion(fireball.x, fireball.y, fireball.size * 2);
            
            // Remove fireball
            bossFireballs.splice(i, 1);
            
            // Show message
            message = `Hit by Cerberdragon fireball! Health: ${Math.ceil(health)}%`;
            showMessage = true;
            messageTimer = 0;
            
            // Check if player is dead
            if (health <= 0) {
                gameOver = true;
                endBossFight(false); // Player lost
            }
            
            // Play hit sound
            const hitSound = new Audio('sounds/explosion.mp3');
            hitSound.volume = 0.4;
            hitSound.play().catch(e => console.log("Hit sound error:", e));
        }
    }
}

// Draw boss warning
function drawBossWarning(ctx) {
    if (!bossWarningShown) return;
    
    // Darken screen
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw warning text with pulsing effect
    const pulseAmount = Math.sin(Date.now() / 200) * 0.2 + 0.8;
    
    // Draw warning box
    ctx.fillStyle = `rgba(139, 0, 0, ${pulseAmount})`;
    ctx.fillRect(canvas.width / 2 - 300, canvas.height / 2 - 100, 600, 200);
    
    ctx.strokeStyle = 'rgba(255, 165, 0, 0.8)';
    ctx.lineWidth = 5;
    ctx.strokeRect(canvas.width / 2 - 300, canvas.height / 2 - 100, 600, 200);
    
    // Draw text
    ctx.font = 'bold 36px Arial';
    ctx.fillStyle = `rgba(255, 255, 255, ${pulseAmount})`;
    ctx.textAlign = 'center';
    ctx.fillText('WARNING!', canvas.width / 2, canvas.height / 2 - 50);
    
    ctx.font = 'bold 24px Arial';
    ctx.fillText('CERBERDRAGON APPROACHING!', canvas.width / 2, canvas.height / 2);
    
    ctx.font = '18px Arial';
    ctx.fillText('The fearsome three-headed dragon has appeared!', canvas.width / 2, canvas.height / 2 + 40);
    ctx.fillText('Survive its attacks to win the game!', canvas.width / 2, canvas.height / 2 + 70);
}

// Draw boss
function drawBoss(ctx) {
    if (!bossActive || bossWarningShown || bossPhase === 0) return;
    
    // Draw boss image
    ctx.drawImage(bossImage, bossPosition.x, bossPosition.y, 300, 200);
    
    // Draw boss health bar
    const phaseProgress = bossPhaseElapsedTime / 
        (bossPhase === 1 ? PHASE_1_DURATION : 
         bossPhase === 2 ? PHASE_2_DURATION : 
         PHASE_3_DURATION);
    
    const totalProgress = (bossPhase - 1) / 3 + (phaseProgress / 3);
    
    // Draw background bar
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(20, 20, canvas.width - 40, 20);
    
    // Draw progress bar
    const barWidth = (canvas.width - 40) * totalProgress;
    const barColor = bossPhase === 1 ? 'rgba(255, 0, 0, 0.7)' : 
                    bossPhase === 2 ? 'rgba(255, 165, 0, 0.7)' : 
                    'rgba(255, 255, 0, 0.7)';
    
    ctx.fillStyle = barColor;
    ctx.fillRect(20, 20, barWidth, 20);
    
    // Draw border
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, canvas.width - 40, 20);
    
    // Draw phase text
    ctx.font = '14px Arial';
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.fillText(`CERBERDRAGON - PHASE ${bossPhase} OF 3`, canvas.width / 2, 35);
    
    // Draw time remaining
    const timeRemaining = bossPhase === 1 ? PHASE_1_DURATION - bossPhaseElapsedTime : 
                         bossPhase === 2 ? PHASE_2_DURATION - bossPhaseElapsedTime : 
                         PHASE_3_DURATION - bossPhaseElapsedTime;
    
    const seconds = Math.ceil(timeRemaining / 1000);
    ctx.fillText(`${seconds}s remaining`, canvas.width - 80, 35);
}

// Draw boss fireballs
function drawBossFireballs(ctx) {
    bossFireballs.forEach(fireball => {
        // Draw particles first (behind fireball)
        fireball.particles.forEach(particle => {
            const gradient = ctx.createRadialGradient(
                particle.x, particle.y, 0,
                particle.x, particle.y, particle.size
            );
            
            gradient.addColorStop(0, `rgba(255, 255, 100, ${particle.alpha})`);
            gradient.addColorStop(0.6, `rgba(255, 100, 0, ${particle.alpha * 0.8})`);
            gradient.addColorStop(1, `rgba(255, 0, 0, 0)`);
            
            ctx.beginPath();
            ctx.fillStyle = gradient;
            ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            ctx.fill();
        });
        
        // Draw fireball with gradient
        ctx.save();
        ctx.translate(fireball.x, fireball.y);
        ctx.rotate(fireball.rotation);
        
        // Create gradient for fireball
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, fireball.size * 1.5);
        gradient.addColorStop(0, 'rgba(255, 255, 200, 0.9)');
        gradient.addColorStop(0.2, 'rgba(255, 255, 0, 0.8)');
        gradient.addColorStop(0.4, 'rgba(255, 150, 0, 0.8)');
        gradient.addColorStop(0.6, 'rgba(255, 100, 0, 0.6)');
        gradient.addColorStop(1, 'rgba(255, 0, 0, 0)');
        
        // Draw main fireball
        ctx.beginPath();
        ctx.fillStyle = gradient;
        ctx.arc(0, 0, fireball.size * 1.5, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw inner core
        const innerGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, fireball.size * 0.7);
        innerGradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        innerGradient.addColorStop(0.5, 'rgba(255, 255, 200, 0.7)');
        innerGradient.addColorStop(1, 'rgba(255, 200, 0, 0)');
        
        ctx.beginPath();
        ctx.fillStyle = innerGradient;
        ctx.arc(0, 0, fireball.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.restore();
    });
}

// End boss fight
function endBossFight(victory) {
    bossActive = false;
    
    // Stop all boss music
    bossMusicPhase1.pause();
    bossMusicPhase2.pause();
    bossMusicPhase3.pause();
    
    if (victory) {
        // Player won
        bossDefeated = true;
        
        // Immediately set game state to victory to prevent returning to normal gameplay
        gameState = "victory";
        
        // Show victory message
        message = "You defeated the Cerberdragon! Game complete!";
        showMessage = true;
        messageTimer = 0;
        
        // Play victory sound
        soundExplosion.currentTime = 0;
        soundExplosion.volume = 0.7;
        soundExplosion.play().catch(e => console.log("Victory sound error:", e));
        
        // Play looping fireworks sound
        victoryFireworksSound.play().catch(e => console.log("Fireworks sound error:", e));
    } else {
        // Player lost, handled by main game
        backgroundMusic.play().catch(e => console.log("Music play error:", e));
    }
}

// Victory screen variables
let victoryFireworks = [];
let victoryRotation = 0;
let victoryStartTime = 0;

// Fruit emoji for fireworks
const victoryFruits = ['🍎', '🍊', '🍋', '🍉', '🍇', '🍓', '🍒', '🍑', '🍍', '🥝'];

// Create a fruit firework
function createFruitFirework() {
    const centerX = canvas.width / 2 + (Math.random() - 0.5) * canvas.width * 0.8;
    const centerY = canvas.height / 2 + (Math.random() - 0.5) * canvas.height * 0.8;
    const fruitEmoji = victoryFruits[Math.floor(Math.random() * victoryFruits.length)];
    const color = `hsl(${Math.random() * 360}, 100%, 50%)`;
    
    // Create particles for the explosion
    const particles = [];
    const particleCount = 15 + Math.floor(Math.random() * 10);
    
    for (let i = 0; i < particleCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        const size = 10 + Math.random() * 20;
        
        particles.push({
            x: centerX,
            y: centerY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: size,
            alpha: 1,
            rotation: Math.random() * Math.PI * 2,
            rotationSpeed: (Math.random() - 0.5) * 0.2,
            emoji: fruitEmoji,
            color: color,
            life: 60 + Math.random() * 30
        });
    }
    
    victoryFireworks.push({
        particles: particles,
        time: Date.now()
    });
    
    // No individual explosion sounds - using continuous fireworks sound instead
}

// Update victory fireworks
function updateVictoryFireworks() {
    // Add new fireworks randomly
    if (Math.random() < 0.1) {
        createFruitFirework();
    }
    
    // Update existing fireworks
    for (let i = victoryFireworks.length - 1; i >= 0; i--) {
        const firework = victoryFireworks[i];
        let allParticlesDead = true;
        
        // Update particles
        for (let j = firework.particles.length - 1; j >= 0; j--) {
            const particle = firework.particles[j];
            
            // Update position
            particle.x += particle.vx;
            particle.y += particle.vy;
            
            // Add gravity
            particle.vy += 0.05;
            
            // Update rotation
            particle.rotation += particle.rotationSpeed;
            
            // Update life and alpha
            particle.life--;
            particle.alpha = particle.life / 90;
            
            if (particle.life <= 0) {
                firework.particles.splice(j, 1);
            } else {
                allParticlesDead = false;
            }
        }
        
        // Remove firework if all particles are dead
        if (allParticlesDead) {
            victoryFireworks.splice(i, 1);
        }
    }
    
    // Update Boozy rotation
    victoryRotation += 0.1; // Rotate at a moderate speed
}

// Reset victory screen variables
function resetVictoryScreen() {
    console.log("Resetting victory screen variables");
    victoryStartTime = 0;
    victoryFireworks = [];
    victoryRotation = 0;
}

// Make the function globally accessible
window.resetVictoryScreen = resetVictoryScreen;
window.updateVictoryFireworks = updateVictoryFireworks;
window.drawVictoryScreen = drawVictoryScreen;

// Draw victory screen
function drawVictoryScreen(ctx) {
    // Initialize victory screen if first time
    if (victoryStartTime === 0) {
        console.log("Initializing victory screen");
        victoryStartTime = Date.now();
        victoryFireworks = [];
        victoryRotation = 0;
        
        // Play the fireworks sound in a loop
        victoryFireworksSound.currentTime = 0;
        victoryFireworksSound.play().catch(e => console.log("Fireworks sound error:", e));
        
        // Create initial fireworks
        for (let i = 0; i < 5; i++) {
            createFruitFirework();
        }
    }
    
    // Create a starry background
    ctx.fillStyle = 'rgb(0, 0, 40)'; // Dark blue background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw stars
    for (let i = 0; i < 100; i++) {
        const x = (Math.sin(i * 567.5) * 0.5 + 0.5) * canvas.width;
        const y = (Math.cos(i * 267.9) * 0.5 + 0.5) * canvas.height;
        const size = (Math.sin(i + Date.now() / 1000) * 0.5 + 0.5) * 3 + 1;
        
        ctx.fillStyle = `rgba(255, 255, 255, ${0.5 + Math.sin(i + Date.now() / 500) * 0.5})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // Draw fireworks
    for (let i = 0; i < victoryFireworks.length; i++) {
        const firework = victoryFireworks[i];
        
        for (let j = 0; j < firework.particles.length; j++) {
            const particle = firework.particles[j];
            
            // Draw fruit emoji
            ctx.save();
            ctx.globalAlpha = particle.alpha;
            ctx.translate(particle.x, particle.y);
            ctx.rotate(particle.rotation);
            
            // Draw colored glow behind emoji
            const gradient = ctx.createRadialGradient(
                0, 0, 0,
                0, 0, particle.size
            );
            
            gradient.addColorStop(0, particle.color);
            gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
            
            ctx.beginPath();
            ctx.fillStyle = gradient;
            ctx.arc(0, 0, particle.size, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw fruit emoji
            ctx.font = `${particle.size * 1.5}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(particle.emoji, 0, 0);
            
            ctx.restore();
        }
    }
    
    // Draw rotating Boozy in the center
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(victoryRotation);
    
    // Draw Boozy with a glowing effect
    const boozySize = 160; // Doubled from 80 to 160
    const glowSize = 180; // Increased glow size to match
    
    // Draw glow
    const glowGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, glowSize);
    glowGradient.addColorStop(0, 'rgba(255, 255, 100, 0.8)');
    glowGradient.addColorStop(0.5, 'rgba(255, 200, 0, 0.4)');
    glowGradient.addColorStop(1, 'rgba(255, 100, 0, 0)');
    
    ctx.beginPath();
    ctx.fillStyle = glowGradient;
    ctx.arc(0, 0, glowSize, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw Boozy image
    ctx.drawImage(gameOverImage, -boozySize/2, -boozySize/2, boozySize, boozySize);
    
    ctx.restore();
    
    // Draw victory text with glowing effect
    const elapsedTime = Date.now() - victoryStartTime;
    const pulse = Math.sin(elapsedTime / 200) * 0.2 + 0.8;
    
    // Draw "VICTORY!" text with glow
    ctx.font = 'bold 60px Arial';
    ctx.textAlign = 'center';
    
    // Glow effect
    ctx.shadowColor = 'gold';
    ctx.shadowBlur = 20 * pulse;
    ctx.fillStyle = `rgba(255, 215, 0, ${pulse})`;
    ctx.fillText('VICTORY!', canvas.width / 2, 100);
    
    // Reset shadow
    ctx.shadowBlur = 0;
    
    // Draw subtitle
    ctx.font = 'bold 30px Arial';
    ctx.fillStyle = 'white';
    ctx.fillText('You defeated the Cerberdragon!', canvas.width / 2, 150);
    
    // Draw score with rainbow color
    const hue = (elapsedTime / 50) % 360;
    ctx.font = 'bold 36px Arial';
    ctx.fillStyle = `hsl(${hue}, 100%, 60%)`;
    ctx.fillText(`Final Score: ${score}`, canvas.width / 2, canvas.height - 100);
    
    // Draw instruction
    ctx.font = '24px Arial';
    ctx.fillStyle = 'white';
    ctx.fillText('Press SPACE to play again', canvas.width / 2, canvas.height - 50);
}
