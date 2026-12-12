import React, { useState } from 'react';
import { Check, Download, Film, Share2, X } from 'lucide-react';
import { GifExportResult, formatFileSize } from '../utils/gifExporter';

interface ExportSheetProps {
  isOpen: boolean;
  isRendering: boolean;
  progress: number;
  result: GifExportResult | null;
  error: string | null;
  isExportingVideo: boolean;
  onClose: () => void;
  onSaveGif: () => void;
  onShareGif: () => Promise<'shared' | 'downloaded' | 'cancelled'>;
  onSaveVideo: () => Promise<void>;
}

export const ExportSheet: React.FC<ExportSheetProps> = ({
  isOpen,
  isRendering,
  progress,
  result,
  error,
  isExportingVideo,
  onClose,
  onSaveGif,
  onShareGif,
  onSaveVideo,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2400);
  };

  const handleShare = async () => {
    const status = await onShareGif();
    if (status === 'shared') {
      showTempFeedback('Shared');
    } else if (status === 'downloaded') {
      showTempFeedback('Saved GIF');
    }
  };

  const handleSave = () => {
    onSaveGif();
    showTempFeedback('Saved GIF');
  };

  const handleVideo = async () => {
    await onSaveVideo();
    showTempFeedback('Saved video');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Export Live Message"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRendering) onClose();
      }}
    >
      <div className="w-full max-w-[400px] bg-[#181920] border border-white/12 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <h2 className="text-[15px] font-semibold tracking-tight text-white">
            {isRendering ? 'Creating Live Message' : 'Ready to Share'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to canvas"
            className="w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Preview Stage */}
        <div className="px-5">
          <div className="relative w-full aspect-[5/4] rounded-2xl bg-[#0e0f14] border border-white/10 overflow-hidden flex items-center justify-center">
            {isRendering && (
              <div className="flex flex-col items-center gap-3 w-full px-8">
                <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-150"
                    style={{ width: `${Math.max(8, progress)}%` }}
                  />
                </div>
                <p className="text-xs font-medium text-white/70 tabular-nums">
                  Encoding looping GIF · {progress}%
                </p>
              </div>
            )}

            {!isRendering && error && (
              <div className="px-6 text-center">
                <p className="text-sm text-rose-300 font-medium">{error}</p>
              </div>
            )}

            {!isRendering && result && (
              <img
                src={result.url}
                alt="Rendered animated Live Message GIF"
                className="w-full h-full object-contain"
              />
            )}
          </div>

          {/* Unboxed clean metadata */}
          {!isRendering && result && (
            <div className="mt-3 flex items-center justify-between text-xs text-white/55 tabular-nums">
              <div className="flex items-center gap-1.5">
                <span>Animated GIF</span>
                <span aria-hidden="true">·</span>
                <span>{formatFileSize(result.sizeBytes)}</span>
                <span aria-hidden="true">·</span>
                <span>{result.durationSec}s loop</span>
              </div>
              {feedback && (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  {feedback}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="p-5 pt-4 flex flex-col gap-2.5">
          {!isRendering && result ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleShare}
                  className="h-12 rounded-xl bg-white text-[#121318] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white/90 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  Share
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="h-12 rounded-xl bg-white/12 text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white/18 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Save GIF
                </button>
              </div>

              <button
                type="button"
                disabled={isExportingVideo}
                onClick={handleVideo}
                className="h-10 rounded-xl text-xs font-medium text-white/65 hover:text-white hover:bg-white/6 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                {isExportingVideo ? 'Recording short video…' : 'Save as short video instead'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-xl bg-white/10 text-white/85 text-sm font-medium hover:bg-white/16 transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
