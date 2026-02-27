// Web Audio Synthesizer for game events without downloading mp3s
class NeonSynth {
    constructor() {
        this.ctx = null;
        this.isMuted = false;
        this.masterVolume = 0.5;
    }

    init() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                this.ctx = new AudioContext();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    playTone(freq, type, duration, vol) {
        if (!this.ctx || this.isMuted) return;
        
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        
        gain.gain.setValueAtTime(vol * this.masterVolume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playMoveSound(isX) {
        this.init();
        if (isX) {
            // High tech blip for X
            this.playTone(880, 'sine', 0.1, 0.4);
            setTimeout(() => this.playTone(1760, 'sine', 0.15, 0.3), 50);
        } else {
            // Lower bass blip for O
            this.playTone(440, 'triangle', 0.1, 0.5);
            setTimeout(() => this.playTone(220, 'triangle', 0.15, 0.4), 50);
        }
    }

    playWinSound() {
        this.init();
        // Happy chord
        const notes = [440, 554.37, 659.25, 880]; // A major arpeggio
        notes.forEach((freq, idx) => {
            setTimeout(() => {
                this.playTone(freq, 'sine', 0.5, 0.3);
            }, idx * 100);
        });
    }

    playLossSound() {
        this.init();
        // Sad chord
        const notes = [440, 415.30, 392.00, 349.23]; // Descending
        notes.forEach((freq, idx) => {
            setTimeout(() => {
                this.playTone(freq, 'sawtooth', 0.4, 0.2);
            }, idx * 150);
        });
    }

    playDrawSound() {
        this.init();
        this.playTone(330, 'square', 0.2, 0.2);
        setTimeout(() => this.playTone(330, 'square', 0.4, 0.2), 200);
    }

    playEmojiPop() {
        this.init();
        this.playTone(1200, 'sine', 0.1, 0.2);
        setTimeout(() => this.playTone(1600, 'sine', 0.1, 0.2), 50);
    }
}

const neonSynth = new NeonSynth();

window.neonSynth = neonSynth; // Export globally
