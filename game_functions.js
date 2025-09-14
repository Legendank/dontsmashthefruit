// Attempt to autoplay intro music with various techniques
function attemptAutoplayIntroMusic() {
    // Create a silent audio context to unlock audio
    try {
        // Create a silent audio context
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const audioContext = new AudioContext();
        
        // Create a silent oscillator
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        gainNode.gain.value = 0; // Silent
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        oscillator.start(0);
        oscillator.stop(0.001); // Very short duration
        
        // Resume audio context if it's suspended
        if (audioContext.state === 'suspended') {
            audioContext.resume().then(() => {
                console.log('Audio context resumed successfully');
                introThemeMusic.play().catch(e => console.log('Still cannot autoplay audio:', e));
            });
        }
        
        // Try multiple approaches to start the intro music
        introThemeMusic.play()
            .catch(e => {
                console.log('Cannot autoplay audio yet:', e);
                
                // Set up various event listeners to try playing as soon as possible
                document.addEventListener('click', () => introThemeMusic.play().catch(e => console.log('Click play failed:', e)), { once: true });
                document.addEventListener('keydown', () => introThemeMusic.play().catch(e => console.log('Keydown play failed:', e)), { once: true });
                document.addEventListener('touchstart', () => introThemeMusic.play().catch(e => console.log('Touch play failed:', e)), { once: true });
                
                // Create a visual indicator that music needs interaction
                const musicPrompt = document.createElement('div');
                musicPrompt.style.position = 'absolute';
                musicPrompt.style.top = '10px';
                musicPrompt.style.left = '50%';
                musicPrompt.style.transform = 'translateX(-50%)';
                musicPrompt.style.padding = '8px 15px';
                musicPrompt.style.background = 'rgba(0,0,0,0.7)';
                musicPrompt.style.color = 'white';
                musicPrompt.style.borderRadius = '5px';
                musicPrompt.style.fontFamily = 'Arial, sans-serif';
                musicPrompt.style.zIndex = '1000';
                musicPrompt.style.textAlign = 'center';
                musicPrompt.innerHTML = 'Click anywhere or press any key to enable music';
                document.body.appendChild(musicPrompt);
                
                // Remove the prompt once music plays
                const removePrompt = () => {
                    if (document.body.contains(musicPrompt)) {
                        document.body.removeChild(musicPrompt);
                    }
                };
                
                introThemeMusic.addEventListener('play', removePrompt);
                setTimeout(removePrompt, 10000); // Remove after 10 seconds anyway
            });
    } catch (e) {
        console.log('Audio context creation failed:', e);
    }
}

// Draw intro screen
function drawIntroScreen() {
    // Draw the background image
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
    
    // Draw animated falling fruits in the background
    for (let i = 0; i < introFruits.length; i++) {
        const fruit = introFruits[i];
        
        // Draw the fruit emoji
        ctx.save();
        ctx.globalAlpha = fruit.opacity;
        ctx.translate(fruit.x, fruit.y);
        ctx.rotate(fruit.rotation);
        ctx.scale(fruit.scale, fruit.scale);
        
        ctx.font = `${fruit.size}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fruit.emoji, 0, 0);
        
        ctx.restore();
    }
    
    // Draw particles
    for (let i = 0; i < introParticles.length; i++) {
        const particle = introParticles[i];
        
        ctx.save();
        ctx.globalAlpha = particle.opacity;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
    
    // Draw game title with animation
    ctx.save();
    ctx.translate(canvas.width / 2, 100); // Moved up from 150 to 100
    ctx.rotate(titleRotation * Math.PI / 180);
    ctx.scale(titleScale, titleScale);
    
    // Draw title shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.font = 'bold 60px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("DON'T SMASH", 5, 5);
    ctx.fillText("THE FRUIT", 5, 75);
    
    // Create gradient for title
    const titleGradient = ctx.createLinearGradient(-200, 0, 200, 100);
    titleGradient.addColorStop(0, '#FF5F6D');
    titleGradient.addColorStop(1, '#FFC371');
    
    ctx.fillStyle = titleGradient;
    ctx.fillText("DON'T SMASH", 0, 0);
    ctx.fillText("THE FRUIT", 0, 70);
    ctx.restore();
    
    // Draw subtitle with fade-in
    ctx.save();
    ctx.globalAlpha = subtitleOpacity;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '24px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("Help Boozy catch the falling fruits!", canvas.width / 2, 200); // Moved up from 250 to 200
    ctx.restore();
    
    // Draw Boozy character with animation
    ctx.save();
    ctx.translate(boozyIntroX, boozyIntroY);
    ctx.rotate(boozyIntroRotation * Math.PI / 180);
    ctx.scale(boozyIntroScale, boozyIntroScale);
    
    // Draw Boozy image
    if (boozyCartImage.complete) {
        ctx.drawImage(boozyCartImage, -boozyCartImage.width / 2, -boozyCartImage.height / 2, boozyCartImage.width, boozyCartImage.height);
    }
    ctx.restore();
    
    // Draw instructions with fade-in
    ctx.save();
    ctx.globalAlpha = instructionsOpacity;
    ctx.fillStyle = '#FFFF00';
    ctx.font = '30px Arial';
    ctx.textAlign = 'center';
    ctx.fillText("Tap Screen to Start", canvas.width / 2, canvas.height - 100);
    
    // Draw controls
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '18px Arial';
    ctx.fillText("🔴 ➡️ : Move Left/Right", canvas.width / 2, canvas.height - 60);
    ctx.fillText("⬆️ : Jump", canvas.width / 2, canvas.height - 30);
    ctx.restore();
    
    // Add fruit emojis around the instructions
    if (instructionsOpacity > 0.5) {
        const fruitEmojis = ['🍎', '🍏', '🍊', '🍌', '🍇', '🍉', '🫐', '🍓', '🍍', '🍒'];
        const pulseScale = 1 + Math.sin(introTimer * 0.1) * 0.1;
        
        ctx.save();
        ctx.font = `${30 * pulseScale}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Draw fruit emoji to the left of the start prompt
        ctx.fillText(fruitEmojis[Math.floor(introTimer / 10) % fruitEmojis.length], 
                    canvas.width / 2 - 200, canvas.height - 100);
        
        // Draw fruit emoji to the right of the start prompt
        ctx.fillText(fruitEmojis[(Math.floor(introTimer / 10) + 5) % fruitEmojis.length], 
                    canvas.width / 2 + 200, canvas.height - 100);
        ctx.restore();
    }
}

// Update intro screen animations
function updateIntroScreen() {
    introTimer++;
    
    // Animate title
    if (titleScale < 1) {
        titleScale += 0.02;
    }
    
    // Add a gentle bobbing motion to the title
    titleRotation = Math.sin(introTimer * 0.02) * 2;
    
    // Fade in subtitle after title appears
    if (introTimer > 30 && subtitleOpacity < 1) {
        subtitleOpacity += 0.02;
    }
    
    // Animate Boozy character
    if (introTimer > 60) {
        // Make sure Boozy moves to the center horizontally
        boozyIntroX = canvas.width / 2;
        
        // Position Boozy vertically with a gentle bobbing motion
        boozyIntroY = canvas.height / 2 + 50 + Math.sin(introTimer * 0.05) * 20;
        
        if (boozyIntroScale < 0.5) { // Reduced from 0.8 to 0.5 to make Boozy smaller
            boozyIntroScale += 0.02;
        }
        
        // Add a gentle bobbing motion to Boozy
        boozyIntroRotation = Math.sin(introTimer * 0.03) * 5;
    }
    
    // Fade in instructions after Boozy appears
    if (introTimer > 90 && instructionsOpacity < 1) {
        instructionsOpacity += 0.02;
    }
    
    // Spawn random fruits
    introFruitTimer++;
    if (introFruitTimer >= 20) { // Spawn a new fruit every 20 frames
        introFruitTimer = 0;
        
        const fruitEmojis = ['🍎', '🍏', '🍊', '🍌', '🍇', '🍉', '🫐', '🍓', '🍍', '🍒'];
        const randomEmoji = fruitEmojis[Math.floor(Math.random() * fruitEmojis.length)];
        
        introFruits.push({
            x: Math.random() * canvas.width,
            y: -50,
            size: 30 + Math.random() * 30,
            speed: 1 + Math.random() * 3,
            rotation: Math.random() * 360,
            rotationSpeed: -2 + Math.random() * 4,
            scale: 0.5 + Math.random() * 0.5,
            opacity: 0.7 + Math.random() * 0.3,
            emoji: randomEmoji
        });
    }
    
    // Update existing fruits
    for (let i = introFruits.length - 1; i >= 0; i--) {
        const fruit = introFruits[i];
        
        // Update position
        fruit.y += fruit.speed;
        
        // Update rotation
        fruit.rotation += fruit.rotationSpeed;
        
        // Remove if off screen
        if (fruit.y > canvas.height + 50) {
            // Create particles when fruit goes off screen
            for (let j = 0; j < 5; j++) {
                introParticles.push({
                    x: fruit.x,
                    y: canvas.height,
                    size: 2 + Math.random() * 5,
                    speedX: -2 + Math.random() * 4,
                    speedY: -Math.random() * 5,
                    color: getRandomBrightColor(),
                    opacity: 1
                });
            }
            
            introFruits.splice(i, 1);
        }
    }
    
    // Update particles
    for (let i = introParticles.length - 1; i >= 0; i--) {
        const particle = introParticles[i];
        
        // Update position
        particle.x += particle.speedX;
        particle.y += particle.speedY;
        
        // Add gravity
        particle.speedY += 0.1;
        
        // Fade out
        particle.opacity -= 0.02;
        
        // Remove if faded out
        if (particle.opacity <= 0) {
            introParticles.splice(i, 1);
        }
    }
}

// Helper function to get random bright colors for particles
function getRandomBrightColor() {
    const hue = Math.floor(Math.random() * 360);
    return `hsl(${hue}, 100%, 70%)`;
}

// Create initial fruits to start the game
function spawnFruit() {
    // Create a few initial fruits to start the game
    for (let i = 0; i < 2; i++) {
        createFruit();
    }
}
