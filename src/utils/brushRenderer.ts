import { BACKGROUND_PRESETS, BackgroundPreset, BackgroundState, Stroke, StrokePoint } from '../types';

const STROKE_PAUSE_DIST = 0.055;
const MIN_SINGLE_POINT_DIST = 0.025;

/** Deterministic pseudo-random helper in [0, 1) */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Convert hex color to {r, g, b} */
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/** Lighten a hex color toward white by ratio [0..1] */
function mixWithWhite(hex: string, ratio: number): string {
  const { r, g, b } = hexToRgb(hex);
  const nr = Math.round(r + (255 - r) * ratio);
  const ng = Math.round(g + (255 - g) * ratio);
  const nb = Math.round(b + (255 - b) * ratio);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

export function getBackgroundPreset(presetId: string): BackgroundPreset {
  return BACKGROUND_PRESETS.find((p) => p.id === presetId) ?? BACKGROUND_PRESETS[0];
}

export function getPresetCssBackground(preset: BackgroundPreset): string {
  if (preset.kind === 'solid') return preset.color;
  const angle = preset.angle ?? 145;
  if (preset.via) {
    return `linear-gradient(${angle}deg, ${preset.from} 0%, ${preset.via} 48%, ${preset.to} 100%)`;
  }
  return `linear-gradient(${angle}deg, ${preset.from} 0%, ${preset.to} 100%)`;
}

/** Draw the active background (solid color, gradient, or cover-fitted photo) onto a 2D context */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  background: BackgroundState,
  photoImg: HTMLImageElement | null
): void {
  if (background.mode === 'photo' && photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
    // Cover-fit image cleanly without stretching
    const imgRatio = photoImg.naturalWidth / photoImg.naturalHeight;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;

    if (imgRatio > canvasRatio) {
      drawH = height;
      drawW = height * imgRatio;
      offsetX = (width - drawW) / 2;
    } else {
      drawW = width;
      drawH = width / imgRatio;
      offsetY = (height - drawH) / 2;
    }

    ctx.drawImage(photoImg, offsetX, offsetY, drawW, drawH);
    // Subtle readability vignette so bright strokes stay crisp on busy photos
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const preset = getBackgroundPreset(background.presetId);
  if (preset.kind === 'solid') {
    ctx.fillStyle = preset.color;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const rad = ((preset.angle ?? 145) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const diag = Math.hypot(width, height) / 2;
  const x0 = cx - Math.sin(rad) * diag;
  const y0 = cy - Math.cos(rad) * diag;
  const x1 = cx + Math.sin(rad) * diag;
  const y1 = cy + Math.cos(rad) * diag;

  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, preset.from);
  if (preset.via) {
    grad.addColorStop(0.48, preset.via);
  }
  grad.addColorStop(1, preset.to);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

/** Calculate total normalized animation distance across all strokes */
export function getTotalTimelineDistance(strokes: Stroke[]): number {
  if (strokes.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < strokes.length; i++) {
    total += Math.max(strokes[i].totalDist, MIN_SINGLE_POINT_DIST);
    if (i < strokes.length - 1) {
      total += STROKE_PAUSE_DIST;
    }
  }
  return total;
}

/** Estimate ideal playback duration in milliseconds based on stroke distance */
export function getPlaybackDurationMs(strokes: Stroke[]): number {
  const dist = getTotalTimelineDistance(strokes);
  // Crisp, lively pace: ~1.4s minimum up to ~5.2s max for dense drawings
  return Math.max(1300, Math.min(5200, 650 + dist * 920));
}

/** Trace a smooth quadratic curve path through points up to maxDist */
function traceSmoothPoints(
  ctx: CanvasRenderingContext2D,
  points: StrokePoint[],
  width: number,
  height: number,
  maxDist: number
): { tipX: number; tipY: number; visiblePoints: { x: number; y: number; dist: number }[] } {
  const visible: { x: number; y: number; dist: number }[] = [];

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.dist <= maxDist) {
      visible.push({ x: p.x * width, y: p.y * height, dist: p.dist });
    } else {
      if (i > 0) {
        const prev = points[i - 1];
        const seg = Math.max(p.dist - prev.dist, 1e-6);
        const t = Math.max(0, Math.min(1, (maxDist - prev.dist) / seg));
        visible.push({
          x: (prev.x + (p.x - prev.x) * t) * width,
          y: (prev.y + (p.y - prev.y) * t) * height,
          dist: maxDist,
        });
      }
      break;
    }
  }

  if (visible.length === 0) {
    const first = points[0];
    return { tipX: first.x * width, tipY: first.y * height, visiblePoints: [] };
  }

  ctx.beginPath();
  if (visible.length === 1) {
    ctx.moveTo(visible[0].x, visible[0].y);
    ctx.lineTo(visible[0].x + 0.01, visible[0].y + 0.01);
  } else {
    ctx.moveTo(visible[0].x, visible[0].y);
    for (let i = 1; i < visible.length - 1; i++) {
      const midX = (visible[i].x + visible[i + 1].x) / 2;
      const midY = (visible[i].y + visible[i + 1].y) / 2;
      ctx.quadraticCurveTo(visible[i].x, visible[i].y, midX, midY);
    }
    const last = visible[visible.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  const tip = visible[visible.length - 1];
  return { tipX: tip.x, tipY: tip.y, visiblePoints: visible };
}

/** Draw a crisp 4-point twinkling star */
function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rotation: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Draw a soft glowing heart particle */
function drawHeartShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rotation: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 0.1, -s * 0.15, -s * 0.95, -s * 0.15, -s * 0.95, s * 0.35);
  ctx.bezierCurveTo(-s * 0.95, s * 0.85, -s * 0.3, s * 1.15, 0, s * 1.45);
  ctx.bezierCurveTo(s * 0.3, s * 1.15, s * 0.95, s * 0.85, s * 0.95, s * 0.35);
  ctx.bezierCurveTo(s * 0.95, -s * 0.15, s * 0.1, -s * 0.15, 0, s * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Draw a delicate 6-branch snowflake */
function drawSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.moveTo(0, 0);
    ctx.lineTo(cos * radius, sin * radius);

    // Little crystal forks
    const bx = cos * radius * 0.62;
    const by = sin * radius * 0.62;
    const forkLen = radius * 0.34;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle + 0.65) * forkLen, by + Math.sin(angle + 0.65) * forkLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle - 0.65) * forkLen, by + Math.sin(angle - 0.65) * forkLen);
  }
  ctx.stroke();
  ctx.restore();
}

/** Sample deterministic evenly-spaced anchor points along visible stroke points */
function sampleAnchors(
  visiblePoints: { x: number; y: number; dist: number }[],
  stepDist: number
): { x: number; y: number; dist: number; index: number }[] {
  if (visiblePoints.length === 0) return [];
  const anchors: { x: number; y: number; dist: number; index: number }[] = [];
  let nextDist = 0;
  let idx = 0;

  for (let i = 0; i < visiblePoints.length; i++) {
    const pt = visiblePoints[i];
    if (pt.dist >= nextDist || i === 0) {
      anchors.push({ x: pt.x, y: pt.y, dist: pt.dist, index: idx });
      idx++;
      nextDist = pt.dist + stepDist;
    }
  }
  return anchors;
}

/** Render a single stroke up to maxDist at animation timestamp timeMs */
function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number,
  maxDist: number,
  timeMs: number,
  isActivelyDrawingTip: boolean
): void {
  if (stroke.points.length === 0) return;

  const scale = width / 480;
  const baseWidth = Math.max(2, stroke.size * scale);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.brush === 'ink') {
    const { tipX, tipY } = traceSmoothPoints(ctx, stroke.points, width, height, maxDist);
    // Soft ink drop for depth
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = baseWidth;
    ctx.stroke();

    // Subtle crisp sheen along center for rich marker feel
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, baseWidth * 0.28);
    ctx.stroke();

    if (isActivelyDrawingTip) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = mixWithWhite(stroke.color, 0.45);
      ctx.beginPath();
      ctx.arc(tipX, tipY, baseWidth * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (stroke.brush === 'glow') {
    const pulse = 0.92 + 0.12 * Math.sin(timeMs * 0.005 + stroke.seed);
    const { tipX, tipY } = traceSmoothPoints(ctx, stroke.points, width, height, maxDist);

    // Wide outer neon bloom
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = baseWidth * 2.2 * pulse;
    ctx.strokeStyle = stroke.color;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = baseWidth * 2.15;
    ctx.stroke();

    // Mid neon tube
    ctx.shadowBlur = baseWidth * 1.15 * pulse;
    ctx.globalAlpha = 0.82;
    ctx.lineWidth = baseWidth * 1.2;
    ctx.stroke();

    // White-hot inner filament
    ctx.shadowBlur = baseWidth * 0.35;
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = mixWithWhite(stroke.color, 0.78);
    ctx.lineWidth = Math.max(1.5, baseWidth * 0.48);
    ctx.stroke();

    if (isActivelyDrawingTip) {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = baseWidth * 2.2;
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tipX, tipY, baseWidth * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (stroke.brush === 'rainbow') {
    const { visiblePoints, tipX, tipY } = traceSmoothPoints(ctx, stroke.points, width, height, maxDist);
    if (visiblePoints.length >= 2) {
      for (let i = 1; i < visiblePoints.length; i++) {
        const prev = visiblePoints[i - 1];
        const curr = visiblePoints[i];
        const hue = (curr.dist * 340 + stroke.seed * 60 + timeMs * 0.045) % 360;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);

        // Soft outer aura
        ctx.strokeStyle = `hsla(${hue}, 95%, 60%, 0.32)`;
        ctx.lineWidth = baseWidth * 1.65;
        ctx.stroke();

        // Vibrant core
        ctx.strokeStyle = `hsl(${hue}, 95%, 64%)`;
        ctx.lineWidth = baseWidth * 0.95;
        ctx.stroke();

        // Pearl inner highlight
        ctx.strokeStyle = `hsla(${hue}, 100%, 88%, 0.65)`;
        ctx.lineWidth = Math.max(1.5, baseWidth * 0.32);
        ctx.stroke();
      }
    } else if (visiblePoints.length === 1) {
      const hue = (stroke.seed * 60 + timeMs * 0.045) % 360;
      ctx.fillStyle = `hsl(${hue}, 95%, 64%)`;
      ctx.beginPath();
      ctx.arc(tipX, tipY, baseWidth * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isActivelyDrawingTip) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = baseWidth * 1.4;
      ctx.beginPath();
      ctx.arc(tipX, tipY, baseWidth * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Particle-enriched brushes: sparkle, hearts, snow
  const { visiblePoints, tipX, tipY } = traceSmoothPoints(ctx, stroke.points, width, height, maxDist);

  // Luminous base ribbon
  ctx.shadowColor = stroke.color;
  ctx.shadowBlur = baseWidth * 0.95;
  ctx.strokeStyle = stroke.color;
  ctx.globalAlpha = stroke.brush === 'sparkle' ? 0.72 : 0.78;
  ctx.lineWidth = baseWidth * 0.88;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = mixWithWhite(stroke.color, 0.72);
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = Math.max(1.5, baseWidth * 0.34);
  ctx.stroke();

  const stepDist =
    stroke.brush === 'sparkle'
      ? Math.max(0.022, baseWidth / (width * 0.75))
      : Math.max(0.036, baseWidth / (width * 0.45));
  const anchors = sampleAnchors(visiblePoints, stepDist);

  for (const anchor of anchors) {
    const h1 = hash01(stroke.seed * 31.7 + anchor.index * 13.3);
    const h2 = hash01(stroke.seed * 53.1 + anchor.index * 29.9);
    const h3 = hash01(stroke.seed * 71.9 + anchor.index * 47.3);
    const h4 = hash01(stroke.seed * 19.3 + anchor.index * 83.1);

    // Pop-in age relative to current drawing tip distance
    const ageDist = Math.max(0, maxDist - anchor.dist);
    const popScale = Math.min(1, 0.35 + (ageDist / 0.05) * 0.65);

    const spread = baseWidth * (0.8 + h2 * 1.55);
    const angle = h1 * Math.PI * 2;
    const px = anchor.x + Math.cos(angle) * spread;
    const py = anchor.y + Math.sin(angle) * spread;

    if (stroke.brush === 'sparkle') {
      const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(timeMs * 0.007 + h3 * Math.PI * 2));
      const starR = baseWidth * (0.42 + h4 * 0.68) * popScale * (0.7 + 0.45 * twinkle);

      ctx.save();
      ctx.globalAlpha = Math.min(1, twinkle * 1.05);
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = baseWidth * 0.9;
      ctx.fillStyle = h4 > 0.35 ? '#FFFFFF' : mixWithWhite(stroke.color, 0.45);
      drawFourPointStar(ctx, px, py, starR, starR * 0.24, timeMs * 0.0008 * (h1 > 0.5 ? 1 : -1) + h2 * Math.PI);

      // Tiny companion stardust dot
      const dotX = anchor.x - Math.cos(angle) * spread * 0.75;
      const dotY = anchor.y - Math.sin(angle) * spread * 0.75;
      ctx.globalAlpha = 0.5 + 0.45 * Math.cos(timeMs * 0.009 + h1 * 10);
      ctx.fillStyle = mixWithWhite(stroke.color, 0.65);
      ctx.beginPath();
      ctx.arc(dotX, dotY, Math.max(1.2, baseWidth * 0.16 * popScale), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (stroke.brush === 'hearts') {
      const floatWave = Math.sin(timeMs * 0.004 + h3 * Math.PI * 2);
      const driftY = -Math.abs(floatWave) * baseWidth * 0.55;
      const heartSize = baseWidth * (0.48 + h4 * 0.55) * popScale * (0.9 + 0.14 * floatWave);

      ctx.save();
      ctx.globalAlpha = 0.72 + 0.28 * (0.5 + 0.5 * floatWave);
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = baseWidth * 0.65;
      ctx.fillStyle = h4 > 0.68 ? mixWithWhite(stroke.color, 0.72) : mixWithWhite(stroke.color, 0.22);
      drawHeartShape(ctx, px, py + driftY - heartSize * 0.5, heartSize, (h2 - 0.5) * 0.55);
      ctx.restore();
    } else if (stroke.brush === 'snow') {
      const drift = Math.sin(timeMs * 0.003 + h3 * Math.PI * 2) * baseWidth * 0.35;
      const shimmer = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(timeMs * 0.006 + h1 * Math.PI * 2));
      const flakeR = baseWidth * (0.46 + h4 * 0.58) * popScale;

      ctx.save();
      ctx.globalAlpha = shimmer;
      ctx.shadowColor = mixWithWhite(stroke.color, 0.4);
      ctx.shadowBlur = baseWidth * 0.7;
      ctx.strokeStyle = h4 > 0.3 ? '#FFFFFF' : mixWithWhite(stroke.color, 0.6);
      ctx.lineWidth = Math.max(1.1, baseWidth * 0.14);
      drawSnowflake(
        ctx,
        px + drift,
        py + Math.cos(timeMs * 0.0025 + h2 * 6) * baseWidth * 0.25,
        flakeR,
        timeMs * 0.0007 * (h1 > 0.5 ? 1 : -1) + h2 * Math.PI
      );
      ctx.restore();
    }
  }

  if (isActivelyDrawingTip) {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = baseWidth * 1.8;
    drawFourPointStar(ctx, tipX, tipY, baseWidth * 1.15, baseWidth * 0.26, timeMs * 0.006);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Render the entire animated composition onto `ctx`.
 * @param progress Playback progress in [0..1]. Pass 1 to render all completed strokes.
 * @param timeMs Animation clock in milliseconds for twinkling/glowing effects.
 * @param showActiveTip Whether to draw the luminous active pen spark at the moving head.
 */
export function renderCompositionFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: Stroke[],
  background: BackgroundState,
  photoImg: HTMLImageElement | null,
  progress: number,
  timeMs: number,
  showActiveTip = false
): void {
  ctx.clearRect(0, 0, width, height);
  drawBackground(ctx, width, height, background, photoImg);

  if (strokes.length === 0) return;

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const totalTimeline = getTotalTimelineDistance(strokes);
  const currentTarget = clampedProgress >= 1 ? totalTimeline + 1 : clampedProgress * totalTimeline;

  let cursor = 0;
  for (let i = 0; i < strokes.length; i++) {
    const stroke = strokes[i];
    const strokeSpan = Math.max(stroke.totalDist, MIN_SINGLE_POINT_DIST);

    if (currentTarget <= cursor) {
      break;
    }

    const remaining = currentTarget - cursor;
    const isComplete = remaining >= strokeSpan;
    const drawDist = isComplete ? stroke.totalDist + 0.001 : Math.min(stroke.totalDist, remaining);

    renderStroke(
      ctx,
      stroke,
      width,
      height,
      drawDist,
      timeMs,
      showActiveTip && !isComplete && clampedProgress < 1
    );

    cursor += strokeSpan + STROKE_PAUSE_DIST;
  }
}
