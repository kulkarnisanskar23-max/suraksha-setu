import * as nsfw from 'nsfwjs';
import * as tf from '@tensorflow/tfjs';
import '@tensorflow/tfjs-backend-webgl';

let model: any = null;

async function loadModel() {
  if (!model) {
    try {
      await tf.ready();
      await tf.setBackend('webgl');
      
      // Add a timeout to model loading to prevent hanging
      const loadPromise = nsfw.load();
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('NSFW model load timeout')), 5000)
      );
      
      model = await Promise.race([loadPromise, timeoutPromise]);
    } catch (e) {
      console.warn('NSFW model loading failed, continuing without scanner:', e);
      throw e;
    }
  }
  return model;
}

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/');
}

/**
 * Returns a reason if the image is considered inappropriate.
 */
export async function scanImageForNudity(file: File): Promise<{ safe: boolean; reason?: string }> {
  if (!isImageFile(file)) return { safe: true };

  try {
    const model = await loadModel();

    const img = document.createElement('img');
    img.src = URL.createObjectURL(file);

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Unable to load image for moderation.'));
    });

    const predictions = await model.classify(img);
    URL.revokeObjectURL(img.src);

    // nsfwjs categories: Porn, Sexy, Neutral, Drawing
    const severity = predictions.reduce((acc, p) => {
      if (p.className === 'Porn' || p.className === 'Sexy') {
        return Math.max(acc, p.probability);
      }
      return acc;
    }, 0);

    const threshold = 0.95; // increased threshold to reduce false positives
    if (severity >= threshold) {
      const highest = predictions
        .filter((p) => p.className === 'Porn' || p.className === 'Sexy')
        .sort((a, b) => b.probability - a.probability)[0];
      return {
        safe: false,
        reason: `Upload blocked: Inappropriate content detected (${highest.className} ${
          Math.round(highest.probability * 100)
        }%).`,
      };
    }

    return { safe: true };
  } catch (error) {
    console.error('NSFW scan failed:', error);
    return { safe: true }; // fallback: allow upload if the scan cannot run
  }
}
