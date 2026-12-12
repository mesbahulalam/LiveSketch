import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { BackgroundState, Stroke } from '../types';
import { getPlaybackDurationMs, renderCompositionFrame } from './brushRenderer';

export interface GifExportResult {
  blob: Blob;
  url: string;
  file: File;
  width: number;
  height: number;
  durationSec: number;
  sizeBytes: number;
}

const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Renders the recorded strokes into a looping animated GIF matching the canvas aspect ratio.
 */
export async function exportAnimatedGif(params: {
  strokes: Stroke[];
  background: BackgroundState;
  photoImg: HTMLImageElement | null;
  aspectRatio: number;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<GifExportResult> {
  const { strokes, background, photoImg, aspectRatio, onProgress, signal } = params;

  // Crisp social-messaging resolution (Samsung Live Message style: fast, lightweight, sharp)
  const targetWidth = 420;
  const clampedAspect = Math.max(0.65, Math.min(1.65, aspectRatio || 1.15));
  const width = Math.round(targetWidth / 2) * 2;
  const height = Math.round(targetWidth / clampedAspect / 2) * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for GIF export.');
  }

  const drawDurationMs = getPlaybackDurationMs(strokes);
  const fps = 18;
  const frameDelayMs = Math.round(1000 / fps);
  const drawFrames = Math.max(20, Math.min(64, Math.round((drawDurationMs / 1000) * fps)));

  // Hold the completed drawing briefly with live twinkling/glowing particles before looping
  const hasAnimatedEffects = strokes.some((s) => s.brush !== 'ink');
  const holdFrames = hasAnimatedEffects ? 12 : 3;
  const totalFrames = drawFrames + holdFrames;

  const usesRainbow = strokes.some((s) => s.brush === 'rainbow');

  // Pre-render completed frame to generate a rich shared 256-color global palette
  renderCompositionFrame(ctx, width, height, strokes, background, photoImg, 1, drawDurationMs, false);
  const finalPixels = ctx.getImageData(0, 0, width, height).data;
  const globalPalette = quantize(finalPixels, 256, { format: 'rgb565' });

  const gif = GIFEncoder();

  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) {
      throw new DOMException('GIF export aborted', 'AbortError');
    }

    const isHoldFrame = i >= drawFrames;
    const progress = isHoldFrame ? 1 : (i + 1) / drawFrames;
    const timeMs = i * frameDelayMs;

    renderCompositionFrame(
      ctx,
      width,
      height,
      strokes,
      background,
      photoImg,
      progress,
      timeMs,
      !isHoldFrame && progress < 1
    );

    const { data } = ctx.getImageData(0, 0, width, height);
    const framePalette = usesRainbow ? quantize(data, 256, { format: 'rgb565' }) : globalPalette;
    const indexed = applyPalette(data, framePalette, 'rgb565');

    // Longer hold on final frame for non-animated ink strokes to keep file tiny
    const delay =
      !hasAnimatedEffects && i === totalFrames - 1
        ? 1100
        : isHoldFrame && i === totalFrames - 1
          ? 240
          : frameDelayMs;

    gif.writeFrame(indexed, width, height, {
      palette: i === 0 || usesRainbow ? framePalette : undefined,
      delay,
      repeat: 0, // Loop forever
    });

    onProgress?.(Math.round(((i + 1) / totalFrames) * 100));

    // Yield periodically so the UI progress indicator remains buttery smooth
    if (i % 3 === 0) {
      await yieldFrame();
    }
  }

  gif.finish();
  const bytes = gif.bytes();
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'image/gif',
  });
  const url = URL.createObjectURL(blob);
  const timestamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const file = new File([blob], `live-message-${timestamp}.gif`, { type: 'image/gif' });

  const totalMs = drawFrames * frameDelayMs + (hasAnimatedEffects ? holdFrames * frameDelayMs + 180 : 1200);

  return {
    blob,
    url,
    file,
    width,
    height,
    durationSec: Number((totalMs / 1000).toFixed(1)),
    sizeBytes: blob.size,
  };
}

/**
 * Optional short video export (MP4 if natively supported by browser MediaRecorder, otherwise WebM).
 */
export async function exportAnimatedVideo(params: {
  strokes: Stroke[];
  background: BackgroundState;
  photoImg: HTMLImageElement | null;
  aspectRatio: number;
}): Promise<{ blob: Blob; file: File; ext: string }> {
  const { strokes, background, photoImg, aspectRatio } = params;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  const mimeCandidates = [
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];

  const chosen = mimeCandidates.find((c) => MediaRecorder.isTypeSupported(c.mime));
  if (!chosen) {
    throw new Error('No supported video codec found.');
  }

  const width = 540;
  const clampedAspect = Math.max(0.65, Math.min(1.65, aspectRatio || 1.15));
  const height = Math.round(width / clampedAspect / 2) * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: 2_200_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const drawDurationMs = getPlaybackDurationMs(strokes);
  const holdMs = 1100;
  const totalMs = drawDurationMs + holdMs;

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Video recording failed.'));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: chosen.mime });
      const timestamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
      const file = new File([blob], `live-message-${timestamp}.${chosen.ext}`, { type: chosen.mime });
      resolve({ blob, file, ext: chosen.ext });
    };

    recorder.start();
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / drawDurationMs);
      renderCompositionFrame(
        ctx,
        width,
        height,
        strokes,
        background,
        photoImg,
        progress,
        elapsed,
        progress < 1
      );

      if (elapsed < totalMs) {
        requestAnimationFrame(step);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(step);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
