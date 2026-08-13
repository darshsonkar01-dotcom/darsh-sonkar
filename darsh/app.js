/**
 * PixelChat RPG - Core Application Logic
 * Synthesizes retro sounds, draws 2D canvas animations, and synchronizes tabs via BroadcastChannel.
 */

// ================= GLOBAL STATE =================
const STATE = {
    // Current User profile
    user: {
        email: '',
        name: 'Player 1',
        class: 'Warrior',
        color: '#e03131',
        level: 1,
        xp: 0,
        gold: 0,
        hp: 100,
        maxHp: 100,
        mp: 50,
        maxMp: 50,
        shieldActive: false,
        inventory: {
            fireball: 1,
            heal: 1,
            confetti: 2,
            shield: 1
        }
    },
    // Friend profile (received via real-time channel)
    friend: {
        email: '',
        name: 'Waiting...',
        class: 'Offline',
        color: '#1971c2',
        level: 1,
        xp: 0,
        gold: 0,
        hp: 100,
        maxHp: 100,
        mp: 50,
        maxMp: 50,
        shieldActive: false,
        online: false,
        lastSeen: 0
    },
    // Current quest
    quest: {
        type: 'chat', // 'chat', 'cast', 'level'
        description: 'Send 5 messages in chat',
        progress: 0,
        target: 5,
        rewardGold: 100,
        completed: false
    },
    // Single-player Tavern Trial levels
    game: {
        stage: 1,
        active: false,
        enemy: {
            name: 'Goblin Guard',
            description: 'Defeat the sneaky tavern thief.',
            level: 1,
            hp: 45,
            maxHp: 45,
            attack: 8
        },
        log: []
    },
    // Audio Context & nodes
    audio: {
        ctx: null,
        bgmNode: null,
        bgmGain: null,
        sfxGain: null,
        musicEnabled: false, // Turned off by default, toggleable
        sfxEnabled: true
    },
    // Canvas animation queue
    animations: [],
    particles: [],
    floatingTexts: [],
    // Peer Sync Channel
    channel: null,
    // Connection handshake timers
    pingInterval: null,
    // Firebase configs
    firebase: {
        enabled: false,
        config: null,
        db: null,
        unsubscribe: null
    }
};

// RPG Class Configuration Definitions
const CLASSES = {
    Warrior: { maxHp: 130, maxMp: 30, bonusGold: 0, badge: 'WARRIOR', icon: '🛡️' },
    Mage:    { maxHp: 90,  maxMp: 80, bonusGold: 0, badge: 'MAGE',    icon: '✨' },
    Rogue:   { maxHp: 100, maxMp: 40, bonusGold: 0, badge: 'ROGUE',   icon: '🗡️' },
    Cleric:  { maxHp: 110, maxMp: 60, bonusGold: 30, badge: 'CLERIC',  icon: '🧪' }
};

const LEVEL_STAGES = [
    {
        name: 'Goblin Guard',
        description: 'Defeat the sneaky tavern thief.',
        maxHp: 45,
        attack: 8,
        rewardXp: 30,
        rewardGold: 60
    },
    {
        name: 'Tavern Bandit',
        description: 'Break through the bandit\'s defenses.',
        maxHp: 60,
        attack: 12,
        rewardXp: 50,
        rewardGold: 90
    },
    {
        name: 'Fire Drake',
        description: 'Face the drake guarding the treasure.',
        maxHp: 90,
        attack: 16,
        rewardXp: 80,
        rewardGold: 130
    }
];

// ================= AUDIO SYNTHESIS ENGINE (WEB AUDIO API) =================

function initAudio() {
    if (STATE.audio.ctx) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        STATE.audio.ctx = new AudioContext();
        
        // SFX Gain Node
        STATE.audio.sfxGain = STATE.audio.ctx.createGain();
        STATE.audio.sfxGain.gain.setValueAtTime(0.3, STATE.audio.ctx.currentTime);
        STATE.audio.sfxGain.connect(STATE.audio.ctx.destination);

        // BGM Gain Node
        STATE.audio.bgmGain = STATE.audio.ctx.createGain();
        STATE.audio.bgmGain.gain.setValueAtTime(0.08, STATE.audio.ctx.currentTime);
        STATE.audio.bgmGain.connect(STATE.audio.ctx.destination);
    } catch (e) {
        console.warn("Web Audio API not supported", e);
    }
}

function playSFX(type) {
    if (!STATE.audio.sfxEnabled || !STATE.audio.ctx) return;
    
    // Ensure Context is resumed
    if (STATE.audio.ctx.state === 'suspended') {
        STATE.audio.ctx.resume();
    }
    
    const ctx = STATE.audio.ctx;
    const now = ctx.currentTime;

    switch (type) {
        case 'click': {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(STATE.audio.sfxGain);
            
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.exponentialRampToValueAtTime(10, now + 0.05);
            
            gain.gain.setValueAtTime(0.5, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
            
            osc.start(now);
            osc.stop(now + 0.05);
            break;
        }
        case 'chat': {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(STATE.audio.sfxGain);
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(600, now);
            osc.frequency.setValueAtTime(400, now + 0.02);
            
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
            
            osc.start(now);
            osc.stop(now + 0.04);
            break;
        }
        case 'send': {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(STATE.audio.sfxGain);
            
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(300, now);
            osc.frequency.exponentialRampToValueAtTime(1200, now + 0.15);
            
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.15);
            
            osc.start(now);
            osc.stop(now + 0.15);
            break;
        }
        case 'receive': {
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();
            
            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(STATE.audio.sfxGain);
            
            osc1.type = 'triangle';
            osc2.type = 'sine';
            
            osc1.frequency.setValueAtTime(523.25, now); // C5
            osc1.frequency.setValueAtTime(659.25, now + 0.08); // E5
            
            osc2.frequency.setValueAtTime(1046.50, now + 0.08); // C6
            
            gain.gain.setValueAtTime(0.25, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
            
            osc1.start(now);
            osc2.start(now + 0.08);
            osc1.stop(now + 0.25);
            osc2.stop(now + 0.25);
            break;
        }
        case 'levelup': {
            // RPG fanfare arpeggio: C4, E4, G4, C5, E5, G5, C6
            const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50];
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(STATE.audio.sfxGain);
                
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + (idx * 0.08));
                
                gain.gain.setValueAtTime(0.2, now + (idx * 0.08));
                gain.gain.exponentialRampToValueAtTime(0.01, now + (idx * 0.08) + 0.3);
                
                osc.start(now + (idx * 0.08));
                osc.stop(now + (idx * 0.08) + 0.35);
            });
            break;
        }
        case 'fireball': {
            // Noise blast with sweep down
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(STATE.audio.sfxGain);
            
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(800, now);
            osc.frequency.exponentialRampToValueAtTime(80, now + 0.45);
            
            gain.gain.setValueAtTime(0.3, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
            
            osc.start(now);
            osc.stop(now + 0.45);
            break;
        }
        case 'heal': {
            // Twinkling arpeggios
            const notes = [587.33, 698.46, 880.00, 1046.50, 1396.91];
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(STATE.audio.sfxGain);
                
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + (idx * 0.05));
                osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + (idx * 0.05) + 0.25);
                
                gain.gain.setValueAtTime(0.12, now + (idx * 0.05));
                gain.gain.exponentialRampToValueAtTime(0.01, now + (idx * 0.05) + 0.25);
                
                osc.start(now + (idx * 0.05));
                osc.stop(now + (idx * 0.05) + 0.25);
            });
            break;
        }
        case 'shield': {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(STATE.audio.sfxGain);
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(987.77, now); // B5
            osc.frequency.linearRampToValueAtTime(493.88, now + 0.2); // B4
            
            gain.gain.setValueAtTime(0.25, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
            
            osc.start(now);
            osc.stop(now + 0.25);
            break;
        }
    }
}

// 8-Bit Chiptune BGM Loop generator
function startBGM() {
    initAudio();
    if (!STATE.audio.musicEnabled || !STATE.audio.ctx) return;
    
    if (STATE.audio.bgmNode) {
        stopBGM();
    }
    
    const ctx = STATE.audio.ctx;
    let sequenceIndex = 0;
    
    // Retro pentatonic progression: E, G, A, B, D
    const bassNotes = [82.41, 98.00, 110.00, 123.47, 146.83, 123.47, 110.00, 98.00]; // E2, G2, A2, B2, D3, B2, A2, G2
    const leadArps = [
        [329.63, 392.00, 440.00], // Em arpeggio (E4, G4, A4)
        [392.00, 493.88, 587.33], // G major arpeggio (G4, B4, D5)
        [440.00, 554.37, 659.25], // A major arpeggio (A4, C#5, E5)
        [493.88, 587.33, 739.99]  // B minor arpeggio (B4, D5, F#5)
    ];

    function scheduleNextBeat() {
        if (!STATE.audio.musicEnabled || !STATE.audio.ctx) return;
        const now = ctx.currentTime;
        
        // 1. Play Bass Note
        const bassFreq = bassNotes[sequenceIndex % bassNotes.length];
        const bassOsc = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bassOsc.connect(bassGain);
        bassGain.connect(STATE.audio.bgmGain);
        
        bassOsc.type = 'triangle';
        bassOsc.frequency.setValueAtTime(bassFreq, now);
        
        bassGain.gain.setValueAtTime(0.5, now);
        bassGain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
        
        bassOsc.start(now);
        bassOsc.stop(now + 0.5);
        
        // 2. Play Arpeggios every 4 beats
        if (sequenceIndex % 4 === 0) {
            const chordIdx = Math.floor(sequenceIndex / 4) % leadArps.length;
            const chord = leadArps[chordIdx];
            
            chord.forEach((freq, noteIdx) => {
                const leadOsc = ctx.createOscillator();
                const leadGain = ctx.createGain();
                leadOsc.connect(leadGain);
                leadGain.connect(STATE.audio.bgmGain);
                
                leadOsc.type = 'sine';
                leadOsc.frequency.setValueAtTime(freq, now + (noteIdx * 0.12));
                
                leadGain.gain.setValueAtTime(0.2, now + (noteIdx * 0.12));
                leadGain.gain.exponentialRampToValueAtTime(0.01, now + (noteIdx * 0.12) + 0.2);
                
                leadOsc.start(now + (noteIdx * 0.12));
                leadOsc.stop(now + (noteIdx * 0.12) + 0.25);
            });
        }
        
        sequenceIndex++;
        // Schedule next note in 500ms
        STATE.audio.bgmTimeout = setTimeout(scheduleNextBeat, 500);
    }
    
    scheduleNextBeat();
}

function stopBGM() {
    if (STATE.audio.bgmTimeout) {
        clearTimeout(STATE.audio.bgmTimeout);
        STATE.audio.bgmTimeout = null;
    }
}

// ================= PROGRAMMATIC PIXEL-ART CANVAS ENGINE =================
const CanvasEngine = {
    canvas: null,
    ctx: null,
    fireplaceFrame: 0,
    avatarBob: 0,
    
    init() {
        this.canvas = document.getElementById('rpg-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.ctx.imageSmoothingEnabled = false;
        
        // Start Render Loop
        this.loop();
    },
    
    drawBackground() {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;
        
        // Draw stone walls (dark purple/grey blocks)
        ctx.fillStyle = '#2c253d';
        ctx.fillRect(0, 0, w, h);
        
        // Draw wood floorboards
        ctx.fillStyle = '#4c3957';
        ctx.fillRect(0, 160, w, h - 160);
        ctx.fillStyle = '#392942';
        for (let y = 160; y < h; y += 24) {
            ctx.fillRect(0, y, w, 2);
        }
        
        // Draw brick fireplace in the center
        const fireX = w / 2 - 40;
        const fireY = 100;
        ctx.fillStyle = '#6e5668';
        ctx.fillRect(fireX, fireY, 80, 60); // Fireplace structure
        ctx.fillStyle = '#1c152e';
        ctx.fillRect(fireX + 16, fireY + 20, 48, 40); // Inside fireplace
        
        // Draw Fireplace bricks details
        ctx.fillStyle = '#5c4558';
        ctx.fillRect(fireX, fireY, 80, 6);
        ctx.fillRect(fireX + 8, fireY + 10, 12, 4);
        ctx.fillRect(fireX + 60, fireY + 10, 12, 4);
        
        // Animated logs & fire (2 alternating frames)
        ctx.fillStyle = '#8c593b'; // Logs
        ctx.fillRect(fireX + 24, fireY + 48, 32, 6);
        
        this.fireplaceFrame = (this.fireplaceFrame + 1) % 40;
        ctx.fillStyle = this.fireplaceFrame < 20 ? '#fd7e14' : '#f03e3e'; // Flame orange/red toggle
        
        // Main flame center
        ctx.beginPath();
        ctx.moveTo(fireX + 40, fireY + 28);
        ctx.lineTo(fireX + 28, fireY + 48);
        ctx.lineTo(fireX + 52, fireY + 48);
        ctx.closePath();
        ctx.fill();
        
        // Flicker embers
        ctx.fillStyle = '#ffd43b'; // Yellow spark
        if (this.fireplaceFrame % 10 < 5) {
            ctx.fillRect(fireX + 36 + (this.fireplaceFrame % 3), fireY + 34 - (this.fireplaceFrame % 6), 3, 3);
        }
        
        // Draw cozy table & mugs
        ctx.fillStyle = '#5c4033'; // Dark brown table
        ctx.fillRect(w / 2 - 30, 185, 60, 20);
        ctx.fillStyle = '#000'; // Table legs
        ctx.fillRect(w / 2 - 25, 205, 4, 15);
        ctx.fillRect(w / 2 + 21, 205, 4, 15);
        // Small mug
        ctx.fillStyle = '#fab005';
        ctx.fillRect(w / 2 - 10, 178, 6, 8);
    },
    
    // Draw programmatic custom pixel characters
    drawAvatar(x, y, char, bobOffset, facingRight) {
        const ctx = this.ctx;
        ctx.save();
        
        // Apply horizontal flip if facing left
        if (!facingRight) {
            ctx.translate(x + 32, y);
            ctx.scale(-1, 1);
            x = 0;
            y = 0;
        } else {
            ctx.translate(x, y);
            x = 0;
            y = 0;
        }
        
        // 1. Draw Body/Robe (Base color)
        ctx.fillStyle = char.color || '#e03131';
        ctx.fillRect(x + 6, y + 20 + bobOffset, 20, 24); // Main cloak body
        
        // 2. Draw Face/Head (Skin tone)
        ctx.fillStyle = '#ffddc1';
        ctx.fillRect(x + 10, y + 8 + bobOffset, 12, 12); // Skin block
        
        // Draw Hair / Cowl
        ctx.fillStyle = '#212529'; // Default hair black
        if (char.class === 'Warrior') {
            // Knight Helmet overlay (grey)
            ctx.fillStyle = '#868e96';
            ctx.fillRect(x + 8, y + 4 + bobOffset, 16, 10);
            ctx.fillStyle = '#adb5bd'; // Visor
            ctx.fillRect(x + 10, y + 10 + bobOffset, 12, 4);
            ctx.fillStyle = '#000'; // Eye slit
            ctx.fillRect(x + 12, y + 11 + bobOffset, 8, 2);
        } else if (char.class === 'Mage') {
            // Wizard Hat overlay
            ctx.fillStyle = '#364fc7'; // Blue Hat
            ctx.fillRect(x + 6, y + 4 + bobOffset, 20, 4); // Brim
            ctx.beginPath();
            ctx.moveTo(x + 16, y);
            ctx.lineTo(x + 8, y + 4);
            ctx.lineTo(x + 24, y + 4);
            ctx.closePath();
            ctx.fill();
            // Golden star on wizard hat
            ctx.fillStyle = '#ffd43b';
            ctx.fillRect(x + 15, y + 2 + bobOffset, 2, 2);
            // Black eyes
            ctx.fillStyle = '#000';
            ctx.fillRect(x + 18, y + 13 + bobOffset, 2, 2);
        } else if (char.class === 'Rogue') {
            // Assassin Hood (Dark grey)
            ctx.fillStyle = '#343a40';
            ctx.fillRect(x + 8, y + 6 + bobOffset, 16, 14);
            ctx.fillStyle = '#ffddc1'; // Face gap
            ctx.fillRect(x + 14, y + 10 + bobOffset, 8, 6);
            ctx.fillStyle = '#000'; // Eyes
            ctx.fillRect(x + 18, y + 12 + bobOffset, 2, 2);
        } else { // Cleric
            // Priest Mitre / Gold Emblem
            ctx.fillStyle = '#f8f9fa'; // White headpiece
            ctx.fillRect(x + 10, y + 2 + bobOffset, 12, 8);
            ctx.fillStyle = '#fab005'; // Gold cross
            ctx.fillRect(x + 15, y + 4 + bobOffset, 2, 4);
            ctx.fillRect(x + 14, y + 5 + bobOffset, 4, 2);
            ctx.fillStyle = '#000'; // Eyes
            ctx.fillRect(x + 18, y + 13 + bobOffset, 2, 2);
        }
        
        // 3. Draw Feet
        ctx.fillStyle = '#495057';
        ctx.fillRect(x + 8, y + 44, 4, 4);
        ctx.fillRect(x + 20, y + 44, 4, 4);
        
        // 4. Draw Class Weapon
        if (char.class === 'Warrior') {
            // Draw Iron Shield (resting)
            ctx.fillStyle = '#ced4da';
            ctx.fillRect(x + 2, y + 22 + bobOffset, 8, 12);
            ctx.fillStyle = '#868e96';
            ctx.fillRect(x + 4, y + 24 + bobOffset, 4, 8);
        } else if (char.class === 'Mage') {
            // Draw glowing Magic Staff
            ctx.fillStyle = '#8c593b'; // Wood rod
            ctx.fillRect(x + 25, y + 14 + bobOffset, 3, 24);
            // Glowing blue mana crystal top
            ctx.fillStyle = '#339af0';
            ctx.fillRect(x + 24, y + 10 + bobOffset, 5, 5);
            // Tiny glow sparkle
            if (this.fireplaceFrame % 10 < 5) {
                ctx.fillStyle = '#74c0fc';
                ctx.fillRect(x + 23, y + 9 + bobOffset, 2, 2);
            }
        } else if (char.class === 'Rogue') {
            // Dagger in hand
            ctx.fillStyle = '#adb5bd'; // Silver dagger
            ctx.fillRect(x + 25, y + 24 + bobOffset, 2, 8);
            ctx.fillStyle = '#fab005'; // Gold handle
            ctx.fillRect(x + 24, y + 30 + bobOffset, 4, 2);
        } else if (char.class === 'Cleric') {
            // Gold sceptre
            ctx.fillStyle = '#fab005';
            ctx.fillRect(x + 25, y + 14 + bobOffset, 3, 24);
            ctx.fillStyle = '#e03131'; // Ruby top jewel
            ctx.fillRect(x + 24, y + 10 + bobOffset, 5, 5);
        }
        
        // 5. Draw Bubble Shield Overlay (if active)
        if (char.shieldActive) {
            ctx.strokeStyle = '#a04ef6';
            ctx.lineWidth = 3;
            ctx.shadowColor = '#a04ef6';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(x + 16, y + 24 + bobOffset, 28, 0, Math.PI * 2);
            ctx.stroke();
            ctx.shadowBlur = 0; // reset shadow
        }
        
        ctx.restore();
    },
    
    // Updates particle and spells animation loops
    updateAndDrawEffects() {
        const ctx = this.ctx;
        
        // 1. Spells Animations (like fireball traversing)
        for (let i = STATE.animations.length - 1; i >= 0; i--) {
            const anim = STATE.animations[i];
            let finished = false;
            
            if (anim.type === 'fireball') {
                anim.progress += 0.05;
                if (anim.progress >= 1.0) {
                    anim.progress = 1.0;
                    finished = true;
                    // Trigger damage visual
                    triggerHitVisuals(anim.targetSide, anim.param);
                }
                
                // Calculate current path position
                const currentX = anim.startX + (anim.targetX - anim.startX) * anim.progress;
                const currentY = anim.startY + (anim.targetY - anim.startY) * anim.progress;
                
                // Draw fireball projectile
                ctx.fillStyle = '#f03e3e';
                ctx.beginPath();
                ctx.arc(currentX, currentY + Math.sin(anim.progress * Math.PI) * -30, 10, 0, Math.PI * 2);
                ctx.fill();
                
                ctx.fillStyle = '#ffd43b';
                ctx.beginPath();
                ctx.arc(currentX, currentY + Math.sin(anim.progress * Math.PI) * -30, 6, 0, Math.PI * 2);
                ctx.fill();
                
                // Add tail particles
                if (Math.random() < 0.6) {
                    STATE.particles.push({
                        x: currentX,
                        y: currentY + Math.sin(anim.progress * Math.PI) * -30 + (Math.random() * 8 - 4),
                        vx: -2 * (anim.targetX > anim.startX ? 1 : -1),
                        vy: Math.random() * 2 - 1,
                        color: Math.random() > 0.5 ? '#f03e3e' : '#ffd43b',
                        life: 1.0,
                        decay: 0.08,
                        size: Math.random() * 4 + 2
                    });
                }
            }
            
            if (finished) {
                STATE.animations.splice(i, 1);
            }
        }
        
        // 2. Particle Systems (explosions, heal dust)
        for (let i = STATE.particles.length - 1; i >= 0; i--) {
            const p = STATE.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= p.decay;
            
            if (p.life <= 0) {
                STATE.particles.splice(i, 1);
                continue;
            }
            
            ctx.fillStyle = p.color;
            ctx.globalAlpha = p.life;
            ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
            ctx.globalAlpha = 1.0;
        }
    },
    
    loop() {
        const loopFn = () => {
            if (!this.canvas || !this.ctx) return;
            
            // Clear
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            
            // Background Elements
            this.drawBackground();
            
            // Character Bob cycle
            this.avatarBob = Math.sin(Date.now() / 200) * 3;
            
            // Draw Player 1 (Self) - Always on Left
            if (STATE.user.email) {
                const myFacing = true; // Always facing right
                this.drawAvatar(80, 130, STATE.user, this.avatarBob, myFacing);
            }
            
            // Draw Player 2 (Companion) - Always on Right
            if (STATE.friend.online) {
                const friendFacing = false; // Always facing left (facing user)
                this.drawAvatar(this.canvas.width - 120, 130, STATE.friend, this.avatarBob, friendFacing);
            }
            
            // Particle system update
            this.updateAndDrawEffects();
            
            requestAnimationFrame(loopFn);
        };
        
        loopFn();
    }
};

// Creates a fireball trajectory animation in queue
function launchFireballAnimation(fromSide, targetSide, amount) {
    const isSelfSender = (fromSide === 'self');
    const startX = isSelfSender ? 100 : CanvasEngine.canvas.width - 100;
    const targetX = isSelfSender ? CanvasEngine.canvas.width - 100 : 100;
    const startY = 160;
    const targetY = 160;
    
    playSFX('fireball');
    
    STATE.animations.push({
        type: 'fireball',
        progress: 0,
        startX: startX,
        startY: startY,
        targetX: targetX,
        targetY: targetY,
        targetSide: targetSide,
        param: amount // damage amt
    });
}

function triggerHitVisuals(targetSide, damage) {
    const isSelfTarget = (targetSide === 'self');
    const x = isSelfTarget ? 100 : CanvasEngine.canvas.width - 100;
    const y = 160;
    
    // Check if target had active Shield
    const targetChar = isSelfTarget ? STATE.user : STATE.friend;
    let finalDamage = damage;
    let shieldAbsorbed = false;
    
    if (targetChar.shieldActive) {
        // Shield absorbs the damage!
        targetChar.shieldActive = false;
        shieldAbsorbed = true;
        finalDamage = 0;
        playSFX('shield');
        
        // Spawn blue energy dust particles
        for (let i = 0; i < 25; i++) {
            STATE.particles.push({
                x: x + 16,
                y: y + 24,
                vx: (Math.random() * 8 - 4),
                vy: (Math.random() * 8 - 4),
                color: '#a04ef6',
                life: 1.0,
                decay: 0.05,
                size: Math.random() * 6 + 3
            });
        }
        
        // Floating Shield Text
        spawnFloatingNumber(x + 10, y - 10, 'BLOCKED!', 'shield-num');
        
        // Sync stats if self was shielded
        if (isSelfTarget) {
            updateStatsUI();
            broadcastStats();
        }
        return;
    }
    
    // Apply damage
    if (isSelfTarget) {
        STATE.user.hp = Math.max(0, STATE.user.hp - damage);
        updateStatsUI();
        broadcastStats();
        
        // Screen Shake effect
        const container = document.getElementById('game-app');
        container.classList.add('screen-shake');
        setTimeout(() => container.classList.remove('screen-shake'), 400);
    }
    
    // Spawns burst particles
    for (let i = 0; i < 20; i++) {
        STATE.particles.push({
            x: x + 16,
            y: y + 24,
            vx: (Math.random() * 6 - 3),
            vy: (Math.random() * 6 - 3) * 1.5 - 2,
            color: '#f03e3e',
            life: 1.0,
            decay: 0.06,
            size: Math.random() * 5 + 2
        });
    }
    
    // Sound FX
    playSFX('click'); // crunch sound
    
    // Floating damage text
    spawnFloatingNumber(x + 10, y - 10, `-${damage} HP`, 'damage-num');
}

function triggerHealVisuals(targetSide, amount) {
    const isSelfTarget = (targetSide === 'self');
    const x = isSelfTarget ? 100 : CanvasEngine.canvas.width - 100;
    const y = 160;
    
    playSFX('heal');
    
    // Apply Healing
    if (isSelfTarget) {
        STATE.user.hp = Math.min(STATE.user.maxHp, STATE.user.hp + amount);
        updateStatsUI();
        broadcastStats();
    }
    
    // Sparkle particles rising
    for (let i = 0; i < 20; i++) {
        STATE.particles.push({
            x: x + Math.random() * 32,
            y: y + 40,
            vx: (Math.random() * 2 - 1),
            vy: -(Math.random() * 3 + 1),
            color: Math.random() > 0.5 ? '#51cf66' : '#fab005',
            life: 1.0,
            decay: 0.04,
            size: Math.random() * 4 + 2
        });
    }
    
    // Floating text
    spawnFloatingNumber(x + 10, y - 10, `+${amount} HP`, 'heal-num');
}

function triggerConfettiVisuals() {
    playSFX('receive');
    
    // Rain colorful particles from top of canvas
    for (let i = 0; i < 60; i++) {
        const colors = ['#e03131', '#1971c2', '#0ca678', '#f59f00', '#9c36b5', '#ffd43b'];
        STATE.particles.push({
            x: Math.random() * CanvasEngine.canvas.width,
            y: Math.random() * -50,
            vx: Math.random() * 2 - 1,
            vy: Math.random() * 3 + 2,
            color: colors[Math.floor(Math.random() * colors.length)],
            life: 1.5,
            decay: 0.02,
            size: Math.random() * 5 + 3
        });
    }
}

// Spawns a floating number overlay above characters
function spawnFloatingNumber(x, y, text, cssClass) {
    const parent = document.getElementById('canvas-overlay-container');
    const el = document.createElement('div');
    el.className = `floating-number ${cssClass}`;
    el.textContent = text;
    
    // Position on screen relative to canvas
    const canvasBounds = CanvasEngine.canvas.getBoundingClientRect();
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    
    parent.appendChild(el);
    setTimeout(() => el.remove(), 1200);
}

// Draw a speech bubble above an avatar
function showSpeechBubble(side, text) {
    const parent = document.getElementById('canvas-overlay-container');
    
    // Remove existing bubble on this side
    const existing = parent.querySelector(`.bubble-${side}`);
    if (existing) existing.remove();
    
    const isSelf = (side === 'self');
    const x = isSelf ? 96 : CanvasEngine.canvas.width - 136;
    const y = 80;
    
    const bubble = document.createElement('div');
    bubble.className = `bubble bubble-${side}`;
    // Limit text size inside the bubble
    bubble.textContent = text.length > 50 ? text.substring(0, 47) + '...' : text;
    bubble.style.left = `${x}px`;
    bubble.style.top = `${y}px`;
    
    parent.appendChild(bubble);
    
    // Auto-remove speech bubble after 4 seconds
    setTimeout(() => {
        bubble.style.animation = 'rise-and-fade 0.4s forwards';
        setTimeout(() => bubble.remove(), 400);
    }, 4000);
}


// ================= REAL-TIME BRIDGING & COMMUNICATION =================

function initBroadcastChannel() {
    // Unique channel based on BOTH emails sorted alphabetically
    const participants = [STATE.user.email.toLowerCase(), STATE.friend.email.toLowerCase()].sort();
    const channelName = `pixelchat_${participants[0]}_${participants[1]}`;
    
    console.log("Initializing BroadcastChannel:", channelName);
    
    if (STATE.channel) {
        STATE.channel.close();
    }
    
    STATE.channel = new BroadcastChannel(channelName);
    STATE.channel.onmessage = handleChannelMessage;
    
    // Start ping interval to handshake connection
    STATE.friend.online = false;
    updateFriendCardUI();
    
    if (STATE.pingInterval) clearInterval(STATE.pingInterval);
    
    // Broadcast ping
    broadcastAction('ping', {
        name: STATE.user.name,
        class: STATE.user.class,
        color: STATE.user.color,
        level: STATE.user.level,
        maxHp: STATE.user.maxHp,
        maxMp: STATE.user.maxMp,
        hp: STATE.user.hp,
        mp: STATE.user.mp,
        gold: STATE.user.gold,
        shieldActive: STATE.user.shieldActive
    });
    
    STATE.pingInterval = setInterval(() => {
        // Only keep pinging if friend is offline
        if (!STATE.friend.online) {
            broadcastAction('ping', {
                name: STATE.user.name,
                class: STATE.user.class,
                color: STATE.user.color,
                level: STATE.user.level,
                maxHp: STATE.user.maxHp,
                maxMp: STATE.user.maxMp,
                hp: STATE.user.hp,
                mp: STATE.user.mp,
                gold: STATE.user.gold,
                shieldActive: STATE.user.shieldActive
            });
        } else {
            // Send regular status sync
            broadcastStats();
            
            // Check if friend timed out (no pong/stats for 10 seconds)
            if (Date.now() - STATE.friend.lastSeen > 10000) {
                console.log("Companion connection timed out.");
                STATE.friend.online = false;
                updateFriendCardUI();
                appendSystemMsg(`*** companion connection lost. ***`);
            }
        }
    }, 3000);
}

function broadcastAction(type, data) {
    if (STATE.firebase.enabled && STATE.firebase.db) {
        // Firebase pipeline
        sendFirebaseAction(type, data);
        return;
    }
    
    if (!STATE.channel) return;
    
    STATE.channel.postMessage({
        sender: STATE.user.email,
        type: type,
        data: data,
        timestamp: Date.now()
    });
}

function handleChannelMessage(e) {
    const { sender, type, data, timestamp } = e.data;
    
    // Avoid receiving messages from ourselves
    if (sender === STATE.user.email) return;
    
    // Record last seen
    STATE.friend.lastSeen = Date.now();
    
    switch (type) {
        case 'ping':
            // Reply with pong
            console.log("Ping received from", sender);
            if (!STATE.friend.online) {
                STATE.friend.online = true;
                STATE.friend.email = sender;
                STATE.friend.name = data.name || sender.split('@')[0];
                STATE.friend.class = data.class;
                STATE.friend.color = data.color;
                STATE.friend.level = data.level;
                STATE.friend.maxHp = data.maxHp;
                STATE.friend.maxMp = data.maxMp;
                STATE.friend.hp = data.hp;
                STATE.friend.mp = data.mp;
                STATE.friend.gold = data.gold;
                STATE.friend.shieldActive = data.shieldActive;
                
                updateFriendCardUI();
                appendSystemMsg(`*** ${STATE.friend.name} has joined the Tavern! ***`);
                playSFX('receive');
            }
            // Send pong back
            broadcastAction('pong', {
                name: STATE.user.name,
                class: STATE.user.class,
                color: STATE.user.color,
                level: STATE.user.level,
                maxHp: STATE.user.maxHp,
                maxMp: STATE.user.maxMp,
                hp: STATE.user.hp,
                mp: STATE.user.mp,
                gold: STATE.user.gold,
                shieldActive: STATE.user.shieldActive
            });
            break;
            
        case 'pong':
            if (!STATE.friend.online) {
                STATE.friend.online = true;
                STATE.friend.email = sender;
                STATE.friend.name = data.name || sender.split('@')[0];
                STATE.friend.class = data.class;
                STATE.friend.color = data.color;
                STATE.friend.level = data.level;
                STATE.friend.maxHp = data.maxHp;
                STATE.friend.maxMp = data.maxMp;
                STATE.friend.hp = data.hp;
                STATE.friend.mp = data.mp;
                STATE.friend.gold = data.gold;
                STATE.friend.shieldActive = data.shieldActive;
                
                updateFriendCardUI();
                appendSystemMsg(`*** Connected to companion: ${STATE.friend.name}! ***`);
                playSFX('receive');
            }
            break;
            
        case 'chat':
            // Display Chat Message
            appendChatMsg(STATE.friend.name, data.text, false);
            showSpeechBubble('friend', data.text);
            playSFX('receive');
            break;
            
        case 'spell':
            const spellType = data.spell;
            console.log("Friend cast spell:", spellType);
            
            if (spellType === 'fireball') {
                launchFireballAnimation('friend', 'self', data.value);
            } else if (spellType === 'heal') {
                triggerHealVisuals('self', data.value);
            } else if (spellType === 'confetti') {
                triggerConfettiVisuals();
            } else if (spellType === 'shield') {
                STATE.friend.shieldActive = true;
                playSFX('shield');
                spawnFloatingNumber(CanvasEngine.canvas.width - 100, 150, 'SHIELDED!', 'shield-num');
            }
            break;
            
        case 'stats':
            // Sync friend's live stats
            STATE.friend.level = data.level;
            STATE.friend.hp = data.hp;
            STATE.friend.maxHp = data.maxHp;
            STATE.friend.mp = data.mp;
            STATE.friend.maxMp = data.maxMp;
            STATE.friend.gold = data.gold;
            STATE.friend.shieldActive = data.shieldActive;
            updateFriendCardUI();
            break;
            
        case 'logout':
            if (STATE.friend.online) {
                STATE.friend.online = false;
                updateFriendCardUI();
                appendSystemMsg(`*** ${STATE.friend.name} logged out. ***`);
            }
            break;
    }
}

function broadcastStats() {
    broadcastAction('stats', {
        level: STATE.user.level,
        hp: STATE.user.hp,
        maxHp: STATE.user.maxHp,
        mp: STATE.user.mp,
        maxMp: STATE.user.maxMp,
        gold: STATE.user.gold,
        shieldActive: STATE.user.shieldActive
    });
}

// ================= DYNAMIC FIREBASE CO-OP SYSTEM =================

function loadFirebaseConfig() {
    const saved = localStorage.getItem('pixelchat_fb_config');
    const enabled = localStorage.getItem('pixelchat_fb_enabled') === 'true';
    if (saved) {
        STATE.firebase.config = JSON.parse(saved);
        STATE.firebase.enabled = enabled;
        
        document.getElementById('online-mode-toggle').checked = enabled;
        document.getElementById('fb-config-text').value = JSON.stringify(STATE.firebase.config, null, 2);
        if (enabled) {
            document.getElementById('firebase-config-fields').classList.remove('hidden');
        }
    }
}

function toggleOnlineCoOp(enabled) {
    STATE.firebase.enabled = enabled;
    localStorage.setItem('pixelchat_fb_enabled', enabled);
    
    if (enabled) {
        document.getElementById('firebase-config-fields').classList.remove('hidden');
    } else {
        document.getElementById('firebase-config-fields').classList.add('hidden');
    }
}

function saveFirebaseConfig() {
    const configText = document.getElementById('fb-config-text').value;
    const enabled = document.getElementById('online-mode-toggle').checked;
    
    try {
        if (enabled && configText.trim() === '') {
            alert("Please paste your Firebase configuration JSON.");
            return;
        }
        
        let config = null;
        if (configText.trim() !== '') {
            config = JSON.parse(configText);
            localStorage.setItem('pixelchat_fb_config', JSON.stringify(config));
        }
        
        localStorage.setItem('pixelchat_fb_enabled', enabled);
        STATE.firebase.enabled = enabled;
        STATE.firebase.config = config;
        
        document.getElementById('config-modal').classList.add('hidden');
        
        if (enabled && config) {
            initFirebaseOnline();
        } else {
            // Fallback to BroadcastChannel
            appendSystemMsg("*** Switched back to Local Browser Tab Sync. ***");
            initBroadcastChannel();
        }
    } catch (e) {
        alert("Invalid Firebase Config JSON format. Please copy it exactly from your Firebase console.");
        console.error(e);
    }
}

function initFirebaseOnline() {
    appendSystemMsg("*** Initializing online Real-time Server (Firebase)... ***");
    
    // Dynamically inject Firebase SDK scripts if they are not already loaded
    if (typeof firebase === 'undefined') {
        const scriptApp = document.createElement('script');
        scriptApp.src = 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js';
        scriptApp.onload = () => {
            const scriptStore = document.createElement('script');
            scriptStore.src = 'https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore-compat.js';
            scriptStore.onload = connectToFirestore;
            document.head.appendChild(scriptStore);
        };
        document.head.appendChild(scriptApp);
    } else {
        connectToFirestore();
    }
}

function connectToFirestore() {
    try {
        if (!firebase.apps.length) {
            firebase.initializeApp(STATE.firebase.config);
        }
        
        STATE.firebase.db = firebase.firestore();
        appendSystemMsg("*** Connected to Firestore Server! ***");
        
        // Define collection name based on participants sorted alphabetically
        const participants = [STATE.user.email.toLowerCase(), STATE.friend.email.toLowerCase()].sort();
        const collectionName = `chat_${participants[0].replace(/[^a-z0-9]/g, '_')}_${participants[1].replace(/[^a-z0-9]/g, '_')}`;
        
        // Unsubscribe from previous listener if exists
        if (STATE.firebase.unsubscribe) {
            STATE.firebase.unsubscribe();
        }
        
        // Listen to active updates
        STATE.firebase.unsubscribe = STATE.firebase.db.collection(collectionName)
            .orderBy('timestamp', 'desc')
            .limit(10)
            .onSnapshot(snapshot => {
                snapshot.docChanges().reverse().forEach(change => {
                    if (change.type === 'added') {
                        const msgData = change.doc.data();
                        
                        // Handshake/message forwarding logic
                        if (msgData.sender !== STATE.user.email) {
                            handleChannelMessage({
                                data: {
                                    sender: msgData.sender,
                                    type: msgData.type,
                                    data: msgData.data,
                                    timestamp: msgData.timestamp
                                }
                            });
                        }
                    }
                });
            }, error => {
                console.error("Firestore listening error: ", error);
                appendSystemMsg("⚠️ Server Error: Make sure Firestore Rules allow open reads/writes.");
            });
            
        // Initial Ping via Firestore
        sendFirebaseAction('ping', {
            name: STATE.user.name,
            class: STATE.user.class,
            color: STATE.user.color,
            level: STATE.user.level,
            maxHp: STATE.user.maxHp,
            maxMp: STATE.user.maxMp,
            hp: STATE.user.hp,
            mp: STATE.user.mp,
            gold: STATE.user.gold,
            shieldActive: STATE.user.shieldActive
        });
        
        // Start ping interval
        if (STATE.pingInterval) clearInterval(STATE.pingInterval);
        STATE.pingInterval = setInterval(() => {
            if (!STATE.friend.online) {
                sendFirebaseAction('ping', {
                    name: STATE.user.name,
                    class: STATE.user.class,
                    color: STATE.user.color,
                    level: STATE.user.level,
                    maxHp: STATE.user.maxHp,
                    maxMp: STATE.user.maxMp,
                    hp: STATE.user.hp,
                    mp: STATE.user.mp,
                    gold: STATE.user.gold,
                    shieldActive: STATE.user.shieldActive
                });
            } else {
                sendFirebaseAction('stats', {
                    level: STATE.user.level,
                    hp: STATE.user.hp,
                    maxHp: STATE.user.maxHp,
                    mp: STATE.user.mp,
                    maxMp: STATE.user.maxMp,
                    gold: STATE.user.gold,
                    shieldActive: STATE.user.shieldActive
                });
                
                if (Date.now() - STATE.friend.lastSeen > 12000) {
                    STATE.friend.online = false;
                    updateFriendCardUI();
                    appendSystemMsg("*** companion disconnected. ***");
                }
            }
        }, 5000);
        
    } catch (e) {
        console.error("Firebase startup failed", e);
        appendSystemMsg("⚠️ Firebase connect failed. Check configuration JSON.");
    }
}

function sendFirebaseAction(type, data) {
    if (!STATE.firebase.db) return;
    
    const participants = [STATE.user.email.toLowerCase(), STATE.friend.email.toLowerCase()].sort();
    const collectionName = `chat_${participants[0].replace(/[^a-z0-9]/g, '_')}_${participants[1].replace(/[^a-z0-9]/g, '_')}`;
    
    STATE.firebase.db.collection(collectionName).add({
        sender: STATE.user.email,
        type: type,
        data: data,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(err => {
        console.warn("Failed to write to Firestore collection:", err);
    });
}

// ================= USER EXPERIENCE & RPG CORE MECHANICS =================

function onLoginSubmit(e) {
    e.preventDefault();
    initAudio();
    
    const userEmail = document.getElementById('user-email').value.trim();
    const friendEmail = document.getElementById('friend-email').value.trim();
    
    if (userEmail.toLowerCase() === friendEmail.toLowerCase()) {
        alert("Your email and companion's email must be different! To play with yourself, open another tab.");
        return;
    }
    
    // Read class setup
    const selectedClass = document.querySelector('input[name="player-class"]:checked').value;
    const selectedColor = document.querySelector('.color-swatch.selected').dataset.color;
    
    // Normalize emails to lowercase to ensure consistent channel/collection names
    STATE.user.email = userEmail.toLowerCase();
    STATE.user.name = userEmail.split('@')[0].toUpperCase();
    STATE.user.class = selectedClass;
    STATE.user.color = selectedColor;
    
    // Set Class Base Stats
    const classData = CLASSES[selectedClass];
    STATE.user.maxHp = classData.maxHp;
    STATE.user.hp = classData.maxHp;
    STATE.user.maxMp = classData.maxMp;
    STATE.user.mp = classData.maxMp;
    STATE.user.gold = 50 + classData.bonusGold;
    
    // Load local storage save (for level persistence per email)
    loadLocalSave();
    
    // Init state elements (normalize friend's email too)
    STATE.friend.email = friendEmail.toLowerCase();
    
    // Setup UI
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('game-app').classList.remove('hidden');
    
    document.getElementById('my-name').textContent = STATE.user.name;
    document.getElementById('my-class-badge').textContent = classData.badge;
    document.getElementById('my-header-avatar').textContent = classData.icon;
    
    // Play enter tavern SFX
    playSFX('levelup');
    
    // Sync UI bars
    updateStatsUI();
    renderInventoryUI();
    
    // Kickoff chiptune music (if enabled)
    if (STATE.audio.musicEnabled) {
        startBGM();
    }
    
    // Set connection channel
    if (STATE.firebase.enabled && STATE.firebase.config) {
        initFirebaseOnline();
    } else {
        initBroadcastChannel();
    }
}

function loadLocalSave() {
    const key = `pixelchat_rpg_save_${STATE.user.email.toLowerCase()}`;
    const saved = localStorage.getItem(key);
    if (saved) {
        try {
            const data = JSON.parse(saved);
            STATE.user.level = data.level || 1;
            STATE.user.xp = data.xp || 0;
            STATE.user.gold = data.gold !== undefined ? data.gold : STATE.user.gold;
            
            // Adjust max health based on level
            const classData = CLASSES[STATE.user.class];
            STATE.user.maxHp = classData.maxHp + (STATE.user.level - 1) * 15;
            STATE.user.maxMp = classData.maxMp + (STATE.user.level - 1) * 10;
            STATE.user.hp = STATE.user.maxHp;
            STATE.user.mp = STATE.user.maxMp;
            
            if (data.inventory) {
                STATE.user.inventory = data.inventory;
            }
        } catch (e) {
            console.error("Failed to load local storage save", e);
        }
    }
}

function saveLocalState() {
    if (!STATE.user.email) return;
    const key = `pixelchat_rpg_save_${STATE.user.email.toLowerCase()}`;
    const data = {
        level: STATE.user.level,
        xp: STATE.user.xp,
        gold: STATE.user.gold,
        inventory: STATE.user.inventory
    };
    localStorage.setItem(key, JSON.stringify(data));
}

function updateStatsUI() {
    // Self details
    document.getElementById('my-hp-fill').style.width = `${(STATE.user.hp / STATE.user.maxHp) * 100}%`;
    document.getElementById('my-hp-text').textContent = `${STATE.user.hp}/${STATE.user.maxHp}`;
    
    document.getElementById('my-mp-fill').style.width = `${(STATE.user.mp / STATE.user.maxMp) * 100}%`;
    document.getElementById('my-mp-text').textContent = `${STATE.user.mp}/${STATE.user.maxMp}`;
    
    const xpPercent = Math.min(100, (STATE.user.xp / getXpRequired(STATE.user.level)) * 100);
    document.getElementById('my-xp-fill').style.width = `${xpPercent}%`;
    document.getElementById('my-xp-text').textContent = `${Math.floor(xpPercent)}%`;
    document.getElementById('my-level').textContent = STATE.user.level;
    document.getElementById('my-gold').textContent = `${STATE.user.gold} GP`;
    
    // Add shield glow to self card if active
    const myCard = document.querySelector('.self-card');
    if (STATE.user.shieldActive) {
        myCard.classList.add('spell-shield-active');
    } else {
        myCard.classList.remove('spell-shield-active');
    }
}

function updateFriendCardUI() {
    const friendCard = document.getElementById('friend-card');
    const statsPanel = document.getElementById('friend-stats-panel');
    
    if (STATE.friend.online) {
        document.getElementById('connection-indicator').className = "connection-status connected";
        document.getElementById('connection-text').textContent = "ONLINE CO-OP ACTIVE";
        
        document.getElementById('friend-name').textContent = STATE.friend.name;
        document.getElementById('friend-class-badge').textContent = STATE.friend.class.toUpperCase();
        document.getElementById('friend-header-avatar').textContent = CLASSES[STATE.friend.class]?.icon || '🤖';
        statsPanel.style.opacity = "1.0";
        
        // HP/MP/XP ratios
        document.getElementById('friend-hp-fill').style.width = `${(STATE.friend.hp / STATE.friend.maxHp) * 100}%`;
        document.getElementById('friend-hp-text').textContent = `${STATE.friend.hp}/${STATE.friend.maxHp}`;
        
        document.getElementById('friend-mp-fill').style.width = `${(STATE.friend.mp / STATE.friend.maxMp) * 100}%`;
        document.getElementById('friend-mp-text').textContent = `${STATE.friend.mp}/${STATE.friend.maxMp}`;
        
        document.getElementById('friend-level').textContent = STATE.friend.level;
        document.getElementById('friend-gold').textContent = `${STATE.friend.gold} GP`;
        
        // Shield glow
        if (STATE.friend.shieldActive) {
            friendCard.classList.add('spell-shield-active');
        } else {
            friendCard.classList.remove('spell-shield-active');
        }
    } else {
        document.getElementById('connection-indicator').className = "connection-status disconnected";
        document.getElementById('connection-text').textContent = "COMPANION OFFLINE";
        
        document.getElementById('friend-name').textContent = "OFFLINE";
        document.getElementById('friend-class-badge').textContent = "WAITING...";
        document.getElementById('friend-header-avatar').textContent = '❓';
        statsPanel.style.opacity = "0.5";
        
        document.getElementById('friend-hp-fill').style.width = "100%";
        document.getElementById('friend-hp-text').textContent = "100/100";
        document.getElementById('friend-mp-fill').style.width = "100%";
        document.getElementById('friend-mp-text').textContent = "50/50";
        document.getElementById('friend-level').textContent = "1";
        document.getElementById('friend-gold').textContent = "0 GP";
        friendCard.classList.remove('spell-shield-active');
    }
}

function getXpRequired(level) {
    return level * 100;
}

// Stats & Gold Progression on Chat send
function grantChatRewards(msgLength) {
    // XP reward = msg length / 2
    let xpGain = Math.ceil(msgLength * 0.5);
    let goldGain = Math.ceil(msgLength * 0.4);
    
    // Rogue special: critical rate on rewards (15% chance to double rewards!)
    if (STATE.user.class === 'Rogue' && Math.random() < 0.15) {
        xpGain *= 2;
        goldGain *= 2;
        spawnFloatingNumber(100, 160, 'CRIT REWARD! x2', 'gold-color');
    }
    
    STATE.user.xp += xpGain;
    STATE.user.gold += goldGain;
    
    // Spawn floating XP and Gold indicators
    spawnFloatingNumber(100, 180, `+${xpGain} XP`, 'xp-num');
    spawnFloatingNumber(100, 200, `+${goldGain} GP`, 'gold-color');
    
    // Check level up
    const xpNeeded = getXpRequired(STATE.user.level);
    if (STATE.user.xp >= xpNeeded) {
        STATE.user.xp -= xpNeeded;
        STATE.user.level += 1;
        
        // Level up details
        const classData = CLASSES[STATE.user.class];
        STATE.user.maxHp = classData.maxHp + (STATE.user.level - 1) * 15;
        STATE.user.maxMp = classData.maxMp + (STATE.user.level - 1) * 10;
        
        // Fully restore HP & MP
        STATE.user.hp = STATE.user.maxHp;
        STATE.user.mp = STATE.user.maxMp;
        
        // Play level up SFX
        playSFX('levelup');
        
        // Trigger Canvas Banner
        showLevelUpBanner();
        
        // Check quest progress
        checkQuestProgress('level', 1);
    }
    
    // Check quest progress
    checkQuestProgress('chat', 1);
    
    updateStatsUI();
    saveLocalState();
    broadcastStats();
}

function showLevelUpBanner() {
    const parent = document.getElementById('canvas-overlay-container');
    const banner = document.createElement('div');
    banner.className = 'level-up-banner';
    banner.innerHTML = `🌟 LEVEL UP! 🌟<br><span style="font-size:0.5rem;color:white;">REACHED LEVEL ${STATE.user.level}</span>`;
    
    parent.appendChild(banner);
    setTimeout(() => banner.remove(), 2500);
}

function loadTrialStage(stageIndex = STATE.game.stage) {
    const stage = LEVEL_STAGES[Math.min(stageIndex - 1, LEVEL_STAGES.length - 1)];
    STATE.game.stage = Math.min(stageIndex, LEVEL_STAGES.length);
    STATE.game.enemy = {
        name: stage.name,
        description: stage.description,
        level: STATE.game.stage,
        maxHp: stage.maxHp + (STATE.game.stage - 1) * 12,
        hp: stage.maxHp + (STATE.game.stage - 1) * 12,
        attack: stage.attack + (STATE.game.stage - 1) * 3,
        rewardXp: stage.rewardXp + (STATE.game.stage - 1) * 20,
        rewardGold: stage.rewardGold + (STATE.game.stage - 1) * 30
    };
    STATE.game.active = false;
    STATE.game.log = [`Stage ${STATE.game.stage} ready: ${STATE.game.enemy.name}`];
    updateTrialUI();
}

function updateTrialUI() {
    document.getElementById('trial-stage').textContent = STATE.game.stage;
    document.getElementById('trial-enemy-name').textContent = STATE.game.enemy.name;
    document.getElementById('trial-enemy-desc').textContent = STATE.game.enemy.description;
    document.getElementById('trial-enemy-attack').textContent = STATE.game.enemy.attack;
    document.getElementById('trial-enemy-hp-fill').style.width = `${Math.max(0, (STATE.game.enemy.hp / STATE.game.enemy.maxHp) * 100)}%`;
    document.getElementById('trial-enemy-hp-text').textContent = `${STATE.game.enemy.hp}/${STATE.game.enemy.maxHp}`;
    document.getElementById('attack-trial-btn').disabled = !STATE.game.active;
    const logElement = document.getElementById('trial-log');
    logElement.innerHTML = STATE.game.log.map(line => `<div>${escapeHTML(line)}</div>`).join('');
    logElement.scrollTop = logElement.scrollHeight;
}

function logTrialEvent(message) {
    STATE.game.log.push(message);
    if (STATE.game.log.length > 6) {
        STATE.game.log.shift();
    }
    updateTrialUI();
}

function startTrial() {
    if (STATE.game.active) return;
    STATE.game.active = true;
    STATE.game.log = [`You enter the Tavern Trial against ${STATE.game.enemy.name}.`];
    logTrialEvent('Press ATTACK to strike the enemy!');
    updateTrialUI();
}

function calculateTrialDamage() {
    let base = 10 + STATE.user.level * 2;
    if (STATE.user.class === 'Warrior') base += 4;
    if (STATE.user.class === 'Rogue') base += 3;
    if (STATE.user.class === 'Mage') base += 2;
    if (STATE.user.class === 'Cleric') base += 1;
    return Math.floor(Math.random() * 8) + base;
}

function attackTrial() {
    if (!STATE.game.active) return;
    const damage = calculateTrialDamage();
    STATE.game.enemy.hp = Math.max(0, STATE.game.enemy.hp - damage);
    logTrialEvent(`You attack ${STATE.game.enemy.name} for ${damage} damage.`);
    playSFX('send');
    updateTrialUI();

    if (STATE.game.enemy.hp <= 0) {
        completeTrial();
        return;
    }

    setTimeout(() => enemyAttack(), 700);
}

function enemyAttack() {
    if (!STATE.game.active) return;
    const attackValue = STATE.game.enemy.attack;
    if (STATE.user.shieldActive) {
        STATE.user.shieldActive = false;
        logTrialEvent(`${STATE.game.enemy.name}'s attack was blocked by your shield!`);
        playSFX('shield');
    } else {
        STATE.user.hp = Math.max(0, STATE.user.hp - attackValue);
        logTrialEvent(`${STATE.game.enemy.name} hits you for ${attackValue} HP.`);
        playSFX('click');
    }

    updateStatsUI();
    updateTrialUI();

    if (STATE.user.hp <= 0) {
        failTrial();
    }
}

function completeTrial() {
    STATE.game.active = false;
    const xpGain = STATE.game.enemy.rewardXp;
    const goldGain = STATE.game.enemy.rewardGold;
    STATE.user.xp += xpGain;
    STATE.user.gold += goldGain;
    logTrialEvent(`Victory! You earned ${xpGain} XP and ${goldGain} GP.`);
    spawnFloatingNumber(100, 180, `+${xpGain} XP`, 'xp-num');
    spawnFloatingNumber(100, 200, `+${goldGain} GP`, 'gold-color');
    playSFX('levelup');
    checkQuestProgress('level', 0);
    updateStatsUI();
    saveLocalState();

    if (STATE.game.stage < LEVEL_STAGES.length) {
        STATE.game.stage += 1;
        setTimeout(() => {
            loadTrialStage(STATE.game.stage);
            logTrialEvent(`Prepare for Stage ${STATE.game.stage}.`);
            updateTrialUI();
        }, 1200);
    } else {
        logTrialEvent('You completed all Tavern Trials! Well done, hero.');
        const attackBtn = document.getElementById('attack-trial-btn');
        if (attackBtn) attackBtn.disabled = true;
    }
}

function failTrial() {
    STATE.game.active = false;
    STATE.user.hp = STATE.user.maxHp;
    STATE.user.mp = STATE.user.maxMp;
    logTrialEvent('You were defeated. Restoring health for your next attempt.');
    spawnFloatingNumber(100, 200, 'DEFEATED!', 'damage-num');
    updateStatsUI();
    saveLocalState();
    setTimeout(() => {
        loadTrialStage(STATE.game.stage);
        logTrialEvent('Try again when ready.');
    }, 1200);
}

// ================= QUEST LOG SYSTEM =================

function loadNewDailyQuest() {
    const quests = [
        { type: 'chat', description: 'Send 5 messages in chat', target: 5, rewardGold: 100 },
        { type: 'cast', description: 'Cast 2 scrolls/spells', target: 2, rewardGold: 120 },
        { type: 'gold', description: 'Earn 150 gold total', target: 150, rewardGold: 80 }
    ];
    
    // Select daily based on date hash
    const date = new Date();
    const day = date.getDate();
    const activeQuest = quests[day % quests.length];
    
    STATE.quest = {
        ...activeQuest,
        progress: 0,
        completed: false
    };
    
    updateQuestUI();
}

function updateQuestUI() {
    const desc = document.getElementById('quest-description');
    desc.textContent = `${STATE.quest.description} (${STATE.quest.progress}/${STATE.quest.target})`;
    
    if (STATE.quest.completed) {
        desc.style.textDecoration = 'line-through';
        desc.style.color = '#12b886'; // completed green
    } else {
        desc.style.textDecoration = 'none';
        desc.style.color = '';
    }
}

function checkQuestProgress(type, amount) {
    if (STATE.quest.completed || STATE.quest.type !== type) return;
    
    STATE.quest.progress = Math.min(STATE.quest.target, STATE.quest.progress + amount);
    updateQuestUI();
    
    if (STATE.quest.progress >= STATE.quest.target) {
        STATE.quest.completed = true;
        STATE.user.gold += STATE.quest.rewardGold;
        
        playSFX('levelup');
        spawnFloatingNumber(100, 160, `QUEST CLEAR! +${STATE.quest.rewardGold} GP`, 'gold-color');
        
        updateQuestUI();
        updateStatsUI();
        saveLocalState();
    }
}


// ================= SPELLS CASTING & INVENTORY SYSTEM =================

function renderInventoryUI() {
    const list = document.getElementById('inventory-list');
    list.innerHTML = '';
    
    const items = [
        { key: 'fireball', emoji: '🔥', name: 'Fireball' },
        { key: 'heal', emoji: '💖', name: 'Heal' },
        { key: 'confetti', emoji: '🎉', name: 'Party Popper' },
        { key: 'shield', emoji: '🛡️', name: 'Mana Barrier' }
    ];
    
    items.forEach(item => {
        const count = STATE.user.inventory[item.key] || 0;
        
        const btn = document.createElement('button');
        btn.className = 'inventory-item';
        btn.title = `Use ${item.name} (${count} left)`;
        btn.disabled = (count <= 0);
        btn.style.opacity = (count <= 0) ? '0.3' : '1.0';
        
        btn.innerHTML = `
            <span class="item-emoji">${item.emoji}</span>
            <span class="item-count">x${count}</span>
        `;
        
        btn.addEventListener('click', () => useInventoryItem(item.key));
        list.appendChild(btn);
    });
}

function useInventoryItem(key) {
    if ((STATE.user.inventory[key] || 0) <= 0) return;
    
    if (!STATE.friend.online && (key === 'fireball' || key === 'heal')) {
        alert("You need your companion online in order to cast spells on them!");
        return;
    }
    
    // Check Mana requirements
    let mpCost = 0;
    if (key === 'fireball') mpCost = 15;
    if (key === 'heal') mpCost = 12;
    if (key === 'shield') mpCost = 10;
    
    if (STATE.user.mp < mpCost) {
        alert(`Not enough Mana (MP)! Requires ${mpCost} MP.`);
        return;
    }
    
    // Consume item & MP
    STATE.user.inventory[key]--;
    STATE.user.mp -= mpCost;
    
    // Trigger visuals and notify peer
    if (key === 'fireball') {
        let dmg = 15;
        // Mage special: Fireball does double damage
        if (STATE.user.class === 'Mage') {
            dmg = 30;
        }
        
        launchFireballAnimation('self', 'friend', dmg);
        broadcastAction('spell', { spell: 'fireball', value: dmg });
    }
    
    else if (key === 'heal') {
        let healAmt = 20;
        // Cleric special: Healing is twice as potent
        if (STATE.user.class === 'Cleric') {
            healAmt = 40;
        }
        
        triggerHealVisuals('friend', healAmt);
        broadcastAction('spell', { spell: 'heal', value: healAmt });
    }
    
    else if (key === 'confetti') {
        triggerConfettiVisuals();
        broadcastAction('spell', { spell: 'confetti' });
    }
    
    else if (key === 'shield') {
        STATE.user.shieldActive = true;
        playSFX('shield');
        spawnFloatingNumber(100, 150, 'SHIELDED!', 'shield-num');
        broadcastAction('spell', { spell: 'shield' });
    }
    
    // Check quest progress
    checkQuestProgress('cast', 1);
    
    updateStatsUI();
    renderInventoryUI();
    saveLocalState();
    broadcastStats();
}

function buyShopItem(key, cost) {
    if (STATE.user.gold < cost) {
        alert("Not enough gold coin GP!");
        return;
    }
    
    STATE.user.gold -= cost;
    STATE.user.inventory[key] = (STATE.user.inventory[key] || 0) + 1;
    
    playSFX('click');
    spawnFloatingNumber(100, 160, `Purchased Scroll!`, 'gold-color');
    
    updateStatsUI();
    renderInventoryUI();
    saveLocalState();
}

// ================= CHAT INPUT / OUTPUT PROCESSING =================

function sendChatMessage() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (text === '') return;
    
    // Append locally
    appendChatMsg(STATE.user.name, text, true);
    showSpeechBubble('self', text);
    
    // Broadcast message
    broadcastAction('chat', { text: text });
    playSFX('send');
    
    // Gain XP/Gold
    grantChatRewards(text.length);
    
    // Reset input
    input.value = '';
}

function appendChatMsg(sender, text, isSelf) {
    const logs = document.getElementById('chat-messages');
    
    const row = document.createElement('div');
    row.className = `chat-row-msg ${isSelf ? '' : 'friend-msg'}`;
    
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    row.innerHTML = `
        <div class="chat-msg-header">
            <span class="chat-msg-sender ${isSelf ? 'chat-msg-self' : 'chat-msg-friend'}">${sender}</span>
            <span class="chat-msg-time">${time}</span>
        </div>
        <div class="chat-msg-content">${escapeHTML(text)}</div>
    `;
    
    logs.appendChild(row);
    
    // Scroll to bottom
    logs.scrollTop = logs.scrollHeight;
}

function appendSystemMsg(text) {
    const logs = document.getElementById('chat-messages');
    const el = document.createElement('div');
    el.className = 'system-message';
    el.textContent = text;
    logs.appendChild(el);
    logs.scrollTop = logs.scrollHeight;
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

// ================= DOM INTERACTION AND HANDLERS =================

document.addEventListener('DOMContentLoaded', () => {
    // Initial UI settings
    loadFirebaseConfig();
    loadNewDailyQuest();
    
    // Canvas Game Sandbox init
    CanvasEngine.init();
    
    // Forms
    document.getElementById('login-form').addEventListener('submit', onLoginSubmit);
    
    // Send Chat
    document.getElementById('send-chat-btn').addEventListener('click', sendChatMessage);
    document.getElementById('chat-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            sendChatMessage();
        } else {
            // Typing sounds click
            if (e.key.length === 1 || e.key === 'Backspace') {
                playSFX('chat');
            }
        }
    });
    
    // Class Card clicking
    const classCards = document.querySelectorAll('.class-card');
    classCards.forEach(card => {
        card.addEventListener('click', () => {
            classCards.forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
            card.querySelector('input').checked = true;
            playSFX('click');
        });
    });
    
    // Color Swatch clicking
    const colorSwatches = document.querySelectorAll('.color-swatch');
    colorSwatches.forEach(swatch => {
        swatch.addEventListener('click', () => {
            colorSwatches.forEach(s => s.classList.remove('selected'));
            swatch.classList.add('selected');
            playSFX('click');
        });
    });
    
    // Merchant Buttons
    document.querySelectorAll('.btn-buy').forEach(btn => {
        btn.addEventListener('click', () => {
            const cost = parseInt(btn.dataset.cost);
            const item = btn.closest('.shop-item').dataset.item;
            buyShopItem(item, cost);
        });
    });

    // Tavern Trial Buttons
    document.getElementById('start-trial-btn').addEventListener('click', () => {
        if (!STATE.user.email) {
            alert('Please log in and enter the tavern first.');
            return;
        }
        startTrial();
    });
    document.getElementById('attack-trial-btn').addEventListener('click', attackTrial);
    
    // Volume Toggles
    const musicBtn = document.getElementById('toggle-music');
    musicBtn.addEventListener('click', () => {
        STATE.audio.musicEnabled = !STATE.audio.musicEnabled;
        musicBtn.textContent = `🎵 Music: ${STATE.audio.musicEnabled ? 'ON' : 'OFF'}`;
        playSFX('click');
        if (STATE.audio.musicEnabled) {
            startBGM();
        } else {
            stopBGM();
        }
    });
    
    const sfxBtn = document.getElementById('toggle-sfx');
    sfxBtn.addEventListener('click', () => {
        STATE.audio.sfxEnabled = !STATE.audio.sfxEnabled;
        sfxBtn.textContent = `🔊 SFX: ${STATE.audio.sfxEnabled ? 'ON' : 'OFF'}`;
        playSFX('click');
    });
    
    // Modals
    const helpBtn = document.getElementById('help-btn');
    const helpModal = document.getElementById('help-modal');
    helpBtn.addEventListener('click', () => {
        helpModal.classList.remove('hidden');
        playSFX('click');
    });
    document.getElementById('close-help-btn').addEventListener('click', () => {
        helpModal.classList.add('hidden');
        playSFX('click');
    });
    
    const configBtn = document.getElementById('config-btn');
    const configModal = document.getElementById('config-modal');
    configBtn.addEventListener('click', () => {
        configModal.classList.remove('hidden');
        playSFX('click');
    });
    document.getElementById('close-config-btn').addEventListener('click', () => {
        configModal.classList.add('hidden');
        playSFX('click');
    });
    document.getElementById('save-config-btn').addEventListener('click', saveFirebaseConfig);
    
    document.getElementById('online-mode-toggle').addEventListener('change', (e) => {
        toggleOnlineCoOp(e.target.checked);
    });
    
    // Initialize trial stage after DOM is ready
    loadTrialStage(1);
    
    // Logout
    document.getElementById('logout-btn').addEventListener('click', () => {
        // notify companion
        broadcastAction('logout');
        
        // Clean session
        if (STATE.pingInterval) clearInterval(STATE.pingInterval);
        if (STATE.channel) STATE.channel.close();
        if (STATE.firebase.unsubscribe) STATE.firebase.unsubscribe();
        
        stopBGM();
        
        STATE.user.email = '';
        STATE.friend.online = false;
        
        document.getElementById('game-app').classList.add('hidden');
        document.getElementById('login-screen').classList.remove('hidden');
        playSFX('click');
    });
});
