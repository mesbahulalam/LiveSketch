import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Palette, Play, Square, Trash2, Undo2 } from 'lucide-react';
import { BrushIcon } from './components/BrushIcons';
import { ExportSheet } from './components/ExportSheet';
import { BackgroundTray, TopToolPopover } from './components/ToolPopovers';
import {
  ActivePopover,
  BackgroundState,
  BrushType,
  DEFAULT_BACKGROUND_ID,
  Stroke,
} from './types';
import {
  getBackgroundPreset,
  getPlaybackDurationMs,
  getPresetCssBackground,
  getTotalTimelineDistance,
  renderCompositionFrame,
} from './utils/brushRenderer';
import {
  GifExportResult,
  exportAnimatedGif,
  exportAnimatedVideo,
} from './utils/gifExporter';

const MAX_RECORDING_DIST = 14; // Soft visual meter capacity for recorded strokes

export default function App() {
  // Brush & background state
  const [brush, setBrush] = useState<BrushType>('sparkle');
  const [brushSize, setBrushSize] = useState<number>(11);
  const [brushColor, setBrushColor] = useState<string>('#FFE600');
  const [background, setBackground] = useState<BackgroundState>({
    mode: 'preset',
    presetId: DEFAULT_BACKGROUND_ID,
    photoUrl: null,
  });

  // Recorded strokes & interactive UI state
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Export modal state
  const [exportOpen, setExportOpen] = useState(false);
  const [isRenderingGif, setIsRenderingGif] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [exportResult, setExportResult] = useState<GifExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExportingVideo, setIsExportingVideo] = useState(false);

  // Refs for zero-lag canvas rendering
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const backgroundRef = useRef<BackgroundState>(background);
  const isPlayingRef = useRef(false);
  const playStartTimeRef = useRef(0);
  const exportAbortRef = useRef<AbortController | null>(null);
  const canvasSizeRef = useRef({ width: 480, height: 380 });
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const exportUrlRef = useRef<string | null>(null);

  exportUrlRef.current = exportResult?.url ?? null;

  strokesRef.current = strokes;
  backgroundRef.current = background;
  isPlayingRef.current = isPlaying;

  const activePreset = useMemo(
    () => getBackgroundPreset(background.presetId),
    [background.presetId]
  );

  const isLightBackdrop = background.mode === 'preset' && Boolean(activePreset.isLight);

  const recordedRatio = useMemo(() => {
    const dist = getTotalTimelineDistance(strokes);
    return Math.min(1, dist / MAX_RECORDING_DIST);
  }, [strokes]);

  const hasStrokes = strokes.length > 0;

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (backgroundRef.current.photoUrl) {
        URL.revokeObjectURL(backgroundRef.current.photoUrl);
      }
      if (exportUrlRef.current) {
        URL.revokeObjectURL(exportUrlRef.current);
      }
    };
  }, []);

  // Resize canvas crisply to match container at devicePixelRatio
  const syncCanvasResolution = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;

    const rect = wrap.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    canvasSizeRef.current = { width: rect.width, height: rect.height };
  }, []);

  useEffect(() => {
    syncCanvasResolution();
    const wrap = canvasWrapRef.current;
    if (!wrap) return;

    const observer = new ResizeObserver(() => {
      syncCanvasResolution();
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [syncCanvasResolution]);

  // Continuous render loop for smooth drawing, animated sparkles/glow/hearts, and playback
  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cssW = canvas.width / dpr;
          const cssH = canvas.height / dpr;

          ctx.save();
          ctx.scale(dpr, dpr);

          const allStrokes = activeStrokeRef.current
            ? [...strokesRef.current, activeStrokeRef.current]
            : strokesRef.current;

          if (isPlayingRef.current && allStrokes.length > 0) {
            const drawMs = getPlaybackDurationMs(allStrokes);
            const holdMs = 1100;
            const cycleMs = drawMs + holdMs;
            const elapsed = (now - playStartTimeRef.current) % cycleMs;
            const progress = Math.min(1, elapsed / drawMs);

            if (progressBarRef.current) {
              progressBarRef.current.style.width = `${Math.round(progress * 100)}%`;
            }
            renderCompositionFrame(
              ctx,
              cssW,
              cssH,
              allStrokes,
              backgroundRef.current,
              photoImgRef.current,
              progress,
              now,
              progress < 1
            );
          } else {
            renderCompositionFrame(
              ctx,
              cssW,
              cssH,
              allStrokes,
              backgroundRef.current,
              photoImgRef.current,
              1,
              now,
              false
            );
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Stop playback helper
  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
  }, []);

  // Pointer drawing handlers
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, pressure: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const pressure = e.pressure && e.pressure > 0 ? Math.max(0.25, Math.min(1, e.pressure)) : 0.65;
    return { x, y, pressure };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

    // Dismiss popovers & stop playback on draw start
    if (activePopover !== null) setActivePopover(null);
    if (isPlaying) stopPlayback();

    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);

    const newStroke: Stroke = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      brush,
      color: brushColor,
      size: brushSize,
      points: [{ x: pt.x, y: pt.y, pressure: pt.pressure, dist: 0 }],
      seed: Math.random() * 1000,
      totalDist: 0,
    };

    activeStrokeRef.current = newStroke;
    setIsDrawing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const current = activeStrokeRef.current;
    if (!current) return;
    e.preventDefault();

    const pt = getNormalizedPoint(e);
    const last = current.points[current.points.length - 1];
    const aspect = canvasSizeRef.current.width / Math.max(1, canvasSizeRef.current.height);
    const dx = (pt.x - last.x) * aspect;
    const dy = pt.y - last.y;
    const segDist = Math.hypot(dx, dy);

    // Filter sub-pixel pointer jitter while preserving crisp curves
    if (segDist < 0.0025) return;

    const nextDist = current.totalDist + segDist;
    current.points.push({
      x: pt.x,
      y: pt.y,
      pressure: pt.pressure,
      dist: nextDist,
    });
    current.totalDist = nextDist;
  };

  const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    const current = activeStrokeRef.current;
    if (!current) return;

    if (e && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    activeStrokeRef.current = null;
    setIsDrawing(false);
    setStrokes((prev) => [...prev, current]);
  };

  // Bottom bar controls
  const handleUndo = useCallback(() => {
    stopPlayback();
    setStrokes((prev) => prev.slice(0, -1));
  }, [stopPlayback]);

  const handleClear = useCallback(() => {
    stopPlayback();
    activeStrokeRef.current = null;
    setStrokes([]);
  }, [stopPlayback]);

  const handleTogglePlay = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    setActivePopover(null);
    if (isPlayingRef.current) {
      stopPlayback();
    } else {
      playStartTimeRef.current = performance.now();
      setIsPlaying(true);
    }
  }, [stopPlayback]);

  // Background selection handlers
  const handleSelectPreset = (presetId: string) => {
    setBackground((prev) => ({
      ...prev,
      mode: 'preset',
      presetId,
    }));
  };

  const handlePickPhotoClick = () => {
    fileInputRef.current?.click();
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const nextUrl = URL.createObjectURL(file);

    const img = new Image();
    img.onload = () => {
      if (backgroundRef.current.photoUrl) {
        URL.revokeObjectURL(backgroundRef.current.photoUrl);
      }
      photoImgRef.current = img;
      setBackground((prev) => ({
        ...prev,
        mode: 'photo',
        photoUrl: nextUrl,
      }));
      setActivePopover(null);
    };
    img.src = nextUrl;

    // Reset input so re-selecting the same photo works
    e.target.value = '';
  };

  // One-Tap Done & GIF Export
  const handleDone = async () => {
    if (strokesRef.current.length === 0) return;

    stopPlayback();
    setActivePopover(null);

    // Revoke previous export blob URL
    if (exportResult?.url) {
      URL.revokeObjectURL(exportResult.url);
    }

    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;

    setExportResult(null);
    setExportError(null);
    setRenderProgress(0);
    setIsRenderingGif(true);
    setExportOpen(true);

    try {
      const { width, height } = canvasSizeRef.current;
      const result = await exportAnimatedGif({
        strokes: strokesRef.current,
        background: backgroundRef.current,
        photoImg: photoImgRef.current,
        aspectRatio: width / Math.max(1, height),
        onProgress: (pct) => setRenderProgress(pct),
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        setExportResult(result);
        setIsRenderingGif(false);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setExportError('Could not render animated GIF. Please try again.');
      setIsRenderingGif(false);
    }
  };

  const handleCloseExport = () => {
    exportAbortRef.current?.abort();
    setIsRenderingGif(false);
    setExportOpen(false);
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveGif = () => {
    if (!exportResult) return;
    triggerDownload(exportResult.blob, exportResult.file.name);
  };

  const handleShareGif = async (): Promise<'shared' | 'downloaded' | 'cancelled'> => {
    if (!exportResult) return 'cancelled';

    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [exportResult.file] })
      ) {
        await navigator.share({
          title: 'Live Message',
          files: [exportResult.file],
        });
        return 'shared';
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return 'cancelled';
      }
    }

    // Graceful fallback when native file share sheet is unavailable (desktop/iframe)
    triggerDownload(exportResult.blob, exportResult.file.name);
    return 'downloaded';
  };

  const handleSaveVideo = async () => {
    if (strokesRef.current.length === 0 || isExportingVideo) return;
    setIsExportingVideo(true);
    try {
      const { width, height } = canvasSizeRef.current;
      const { blob, file } = await exportAnimatedVideo({
        strokes: strokesRef.current,
        background: backgroundRef.current,
        photoImg: photoImgRef.current,
        aspectRatio: width / Math.max(1, height),
      });
      triggerDownload(blob, file.name);
    } catch {
      // Fallback to saving GIF if MediaRecorder is unavailable
      if (exportResult) {
        triggerDownload(exportResult.blob, exportResult.file.name);
      }
    } finally {
      setIsExportingVideo(false);
    }
  };

  // Keyboard shortcuts for desktop usability
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (exportOpen) {
        if (e.key === 'Escape') handleCloseExport();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'Escape') {
        setActivePopover(null);
      } else if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
        if (strokesRef.current.length > 0) {
          e.preventDefault();
          handleTogglePlay();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportOpen, handleUndo, handleTogglePlay]);

  // Visual style for the half-screen sheet wrapper so the translucent bars harmonize with the canvas background
  const sheetBgStyle: React.CSSProperties =
    background.mode === 'photo' && background.photoUrl
      ? {
          backgroundImage: `url(${background.photoUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : {
          background: getPresetCssBackground(activePreset),
        };

  const togglePopover = (next: ActivePopover) => {
    setActivePopover((prev) => (prev === next ? null : next));
  };

  // Scale inner dot inside the white Thickness button cleanly (6px..22px)
  const thicknessDotPx = Math.round(6 + ((brushSize - 4) / (26 - 4)) * 16);

  return (
    <main
      className="fixed inset-0 flex flex-col justify-end items-center bg-[#121215] overflow-hidden"
      onPointerDown={() => {
        if (activePopover !== null) setActivePopover(null);
      }}
    >
      {/* Hidden native device photo picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Half-Screen Drawing Pad anchored immediately to the bottom of the screen */}
      <section
        aria-label="Live Message Drawing Pad"
        onPointerDown={(e) => e.stopPropagation()}
        style={sheetBgStyle}
        className="relative w-full sm:max-w-[540px] md:max-w-[580px] h-[60dvh] min-h-[430px] max-h-[600px] rounded-t-[24px] overflow-hidden flex flex-col shadow-[0_-18px_56px_rgba(0,0,0,0.68)] border-t border-x border-white/14"
      >
        {/* Top Toolbar: Brush / Thickness / Color on left, One-Tap Done on right */}
        <header
          className={`relative z-20 flex items-center justify-between px-3 py-2 shrink-0 backdrop-blur-md transition-colors ${
            isLightBackdrop
              ? 'bg-black/32 border-b border-black/10'
              : 'bg-black/28 border-b border-white/12'
          }`}
        >
          {/* Left 3 iconic circular controls matching Samsung Experience Live Message */}
          <div className="flex items-center gap-2">
            {/* 1. Brush Style */}
            <button
              type="button"
              onClick={() => togglePopover('brush')}
              aria-label="Select animated brush"
              aria-expanded={activePopover === 'brush'}
              title="Brush effect"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90"
            >
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-150 active:scale-95 ${
                  activePopover === 'brush'
                    ? 'bg-white shadow-md'
                    : 'bg-white/14 border-[1.75px] border-white/85 hover:bg-white/22'
                }`}
              >
                <BrushIcon
                  brush={brush}
                  selected={activePopover === 'brush'}
                  className="w-6 h-6"
                />
              </span>
            </button>

            {/* 2. Brush Thickness (White circle with live-scaled inner colored dot) */}
            <button
              type="button"
              onClick={() => togglePopover('size')}
              aria-label="Adjust brush thickness"
              aria-expanded={activePopover === 'size'}
              title="Brush thickness"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90"
            >
              <span
                className={`w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-sm transition-transform duration-150 active:scale-95 ${
                  activePopover === 'size' ? 'ring-2 ring-white/60 scale-105' : ''
                }`}
              >
                <span
                  className="rounded-full transition-all duration-100 border border-black/10"
                  style={{
                    width: `${thicknessDotPx}px`,
                    height: `${thicknessDotPx}px`,
                    backgroundColor: brush === 'rainbow' ? '#ec4899' : brushColor,
                  }}
                />
              </span>
            </button>

            {/* 3. Brush Color */}
            <button
              type="button"
              onClick={() => togglePopover('color')}
              aria-label="Select brush color"
              aria-expanded={activePopover === 'color'}
              title="Brush color"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90"
            >
              <span
                className={`w-10 h-10 rounded-full border-2 border-white shadow-sm transition-transform duration-150 active:scale-95 ${
                  activePopover === 'color' ? 'scale-105 ring-2 ring-white/50' : ''
                }`}
                style={{
                  background:
                    brush === 'rainbow'
                      ? 'conic-gradient(from 0deg, #ff3b30, #ff9500, #ffcc00, #34c759, #007aff, #af52de, #ff3b30)'
                      : brushColor,
                }}
              />
            </button>
          </div>

          {/* Right Action: One-Tap Done & Export */}
          <button
            type="button"
            disabled={!hasStrokes}
            onClick={handleDone}
            className={`min-h-[40px] px-5 rounded-full text-sm font-semibold tracking-tight transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90 ${
              hasStrokes
                ? 'bg-white text-[#121318] shadow-md hover:bg-white/92 active:scale-95 cursor-pointer'
                : 'bg-white/18 text-white/45 cursor-not-allowed'
            }`}
          >
            Done
          </button>
        </header>

        {/* Floating Top Tool Popovers (Brush / Thickness / Color) */}
        <TopToolPopover
          activePopover={activePopover}
          brush={brush}
          size={brushSize}
          color={brushColor}
          onSelectBrush={(nextBrush) => setBrush(nextBrush)}
          onChangeSize={(nextSize) => setBrushSize(nextSize)}
          onSelectColor={(nextColor) => setBrushColor(nextColor)}
          onClose={() => setActivePopover(null)}
        />

        {/* Subtle Recording / Playback Progress Line */}
        <div className="relative z-10 h-[2.5px] w-full bg-white/10 shrink-0 overflow-hidden">
          <div
            ref={progressBarRef}
            className="h-full"
            style={{
              width: isPlaying ? '0%' : `${Math.round(recordedRatio * 100)}%`,
              backgroundColor: isPlaying ? '#ffffff' : brushColor,
              opacity: hasStrokes || isPlaying ? 0.9 : 0,
              transition: isPlaying ? 'none' : 'width 150ms ease-out',
            }}
          />
        </div>

        {/* Interactive Drawing Canvas */}
        <div ref={canvasWrapRef} className="relative flex-1 w-full min-h-0 overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="block w-full h-full touch-none cursor-crosshair"
          />

          {/* Quiet centered prompt matching Screenshot 2 — disappears instantly on first stroke */}
          {!hasStrokes && !isDrawing && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
              <p
                className={`text-[19px] sm:text-[21px] font-medium tracking-tight text-center select-none ${
                  isLightBackdrop ? 'text-black/38' : 'text-white/42'
                }`}
              >
                Draw or write message here
              </p>
            </div>
          )}

          {/* Quick Background Swatch & Photo Picker Tray (Screenshot 5 style) */}
          <BackgroundTray
            open={activePopover === 'background'}
            background={background}
            onSelectPreset={handleSelectPreset}
            onPickPhotoClick={handlePickPhotoClick}
          />
        </div>

        {/* Minimal Bottom Bar: Background Toggle, Undo, Clear, Play Preview */}
        <footer
          className={`relative z-20 shrink-0 pb-safe backdrop-blur-md transition-colors ${
            isLightBackdrop
              ? 'bg-black/32 border-t border-black/10'
              : 'bg-black/30 border-t border-white/12'
          }`}
        >
          <div className="grid grid-cols-4 items-center h-[56px] px-2">
            {/* Quick Background Toggle */}
            <button
              type="button"
              onClick={() => togglePopover('background')}
              aria-label="Change background color or photo"
              aria-expanded={activePopover === 'background'}
              title="Background"
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 ${
                activePopover === 'background'
                  ? 'text-white bg-white/16'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Palette className="w-[21px] h-[21px]" aria-hidden="true" />
              <span className="text-[10px] font-medium leading-none tracking-tight">Background</span>
            </button>

            {/* Undo */}
            <button
              type="button"
              disabled={!hasStrokes}
              onClick={handleUndo}
              aria-label="Undo last stroke"
              title="Undo"
              className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-white/85 hover:text-white hover:bg-white/10 transition-colors active:scale-95 disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85"
            >
              <Undo2 className="w-[21px] h-[21px]" aria-hidden="true" />
              <span className="text-[10px] font-medium leading-none tracking-tight">Undo</span>
            </button>

            {/* Clear */}
            <button
              type="button"
              disabled={!hasStrokes}
              onClick={handleClear}
              aria-label="Clear canvas"
              title="Clear"
              className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-white/85 hover:text-white hover:bg-white/10 transition-colors active:scale-95 disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85"
            >
              <Trash2 className="w-[21px] h-[21px]" aria-hidden="true" />
              <span className="text-[10px] font-medium leading-none tracking-tight">Clear</span>
            </button>

            {/* Play / Stop Stroke Preview */}
            <button
              type="button"
              disabled={!hasStrokes}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Stop preview playback' : 'Play animated stroke preview'}
              title={isPlaying ? 'Stop' : 'Play preview'}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95 disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 ${
                isPlaying
                  ? 'text-white bg-white/18'
                  : 'text-white/90 hover:text-white hover:bg-white/10'
              }`}
            >
              {isPlaying ? (
                <Square className="w-[19px] h-[19px] fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-[21px] h-[21px] fill-current" aria-hidden="true" />
              )}
              <span className="text-[10px] font-medium leading-none tracking-tight">
                {isPlaying ? 'Stop' : 'Play'}
              </span>
            </button>
          </div>
        </footer>
      </section>

      {/* One-Tap Done Export & Native Share Sheet */}
      <ExportSheet
        isOpen={exportOpen}
        isRendering={isRenderingGif}
        progress={renderProgress}
        result={exportResult}
        error={exportError}
        isExportingVideo={isExportingVideo}
        onClose={handleCloseExport}
        onSaveGif={handleSaveGif}
        onShareGif={handleShareGif}
        onSaveVideo={handleSaveVideo}
      />
    </main>
  );
}
