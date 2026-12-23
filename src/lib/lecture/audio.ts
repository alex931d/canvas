/*
 * Lecture to board, the sound: a recording (or the sound of a video) turned
 * into 16 kHz mono and cut into chunks of a few minutes, each sent to be
 * transcribed as a small WAV file. Speech-to-text services take files up to
 * about 25 MB; five minutes of 16 kHz 16-bit mono is under 10 MB.
 * `decodeLecture` needs a browser; the rest is pure, for the unit tests.
 */

/** Speech-to-text models work at 16 kHz. */
export const LECTURE_RATE = 16000;
/** How long each transcribed chunk is, in seconds. */
export const CHUNK_SECONDS = 5 * 60;

export type AudioChunk = { offset: number; samples: Float32Array };

/** Cut samples into chunks of `seconds`, each with where it starts (seconds). */
export function chunkSamples(samples: Float32Array, rate: number, seconds = CHUNK_SECONDS): AudioChunk[] {
  const size = Math.max(1, Math.round(rate * seconds));
  const out: AudioChunk[] = [];
  for (let i = 0; i < samples.length; i += size)
    out.push({ offset: i / rate, samples: samples.subarray(i, Math.min(samples.length, i + size)) });
  return out;
}

/** Samples (−1 to 1) as a 16-bit mono PCM WAV file. */
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const bytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + bytes);
  const v = new DataView(buf);
  const text = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  v.setUint32(4, 36 + bytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true); // fmt chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); // bytes per second
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits per sample
  text(36, "data");
  v.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return buf;
}

/** Is there anything louder than a whisper in these samples? (Silent chunks aren't sent.) */
export function hasSound(samples: Float32Array, threshold = 0.01): boolean {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 16) peak = Math.max(peak, Math.abs(samples[i]));
  return peak >= threshold;
}

/**
 * A recording or video file's sound, as 16 kHz mono samples and its length.
 * Browser only: the browser decodes whatever it can play.
 */
export async function decodeLecture(file: Blob): Promise<{ samples: Float32Array; duration: number }> {
  const data = await file.arrayBuffer();
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(data);
  } catch {
    throw new Error("This browser can't read the sound in that file. Try an MP3, M4A, WAV, WebM or MP4.");
  } finally {
    void ctx.close();
  }
  const length = Math.max(1, Math.ceil(decoded.duration * LECTURE_RATE));
  const offline = new OfflineAudioContext(1, length, LECTURE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return { samples: rendered.getChannelData(0), duration: decoded.duration };
}
