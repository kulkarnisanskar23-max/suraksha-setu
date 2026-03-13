/**
 * Programmatic audio effects using Web Audio API
 */

let audioCtx: AudioContext | null = null;

const initAudio = () => {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  return audioCtx;
};

/**
 * Plays a siren sound (oscillating frequency)
 * Used to warn users about unsafe file detections
 */
export const playSiren = () => {
  try {
    const ctx = initAudio();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    const duration = 4; // seconds
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    
    // Create siren effect (urgent wailing)
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(400, now);
    for (let i = 0; i < duration; i += 0.5) {
      osc.frequency.exponentialRampToValueAtTime(1000, now + i + 0.25);
      osc.frequency.exponentialRampToValueAtTime(400, now + i + 0.5);
    }

    // Fade in/out
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.1);
    gain.gain.linearRampToValueAtTime(0.3, now + duration - 0.2);
    gain.gain.linearRampToValueAtTime(0, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(now + duration);
  } catch (error) {
    console.warn('Audio alert failed (likely due to browse user-interaction policy):', error);
  }
};
