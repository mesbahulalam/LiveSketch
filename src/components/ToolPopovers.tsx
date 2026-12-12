import React, { useRef } from 'react';
import { Check, ImagePlus } from 'lucide-react';
import {
  ActivePopover,
  BACKGROUND_PRESETS,
  BRUSH_LIST,
  BackgroundState,
  BrushType,
  COLOR_SWATCHES,
} from '../types';
import { getPresetCssBackground } from '../utils/brushRenderer';
import { BrushIcon } from './BrushIcons';

interface TopPopoverProps {
  activePopover: ActivePopover;
  brush: BrushType;
  size: number;
  color: string;
  onSelectBrush: (brush: BrushType) => void;
  onChangeSize: (size: number) => void;
  onSelectColor: (color: string) => void;
  onClose: () => void;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.72;
}

/**
 * Floating dark translucent popovers anchored right below the top-left
 * Brush / Thickness / Color controls, matching Screenshots 1, 3, and 4.
 */
export const TopToolPopover: React.FC<TopPopoverProps> = ({
  activePopover,
  brush,
  size,
  color,
  onSelectBrush,
  onChangeSize,
  onSelectColor,
  onClose,
}) => {
  const customColorInputRef = useRef<HTMLInputElement>(null);

  if (activePopover !== 'brush' && activePopover !== 'size' && activePopover !== 'color') {
    return null;
  }

  // Upward pointer caret x-offset aligned directly under each top-left 44px button
  const caretLeft =
    activePopover === 'brush'
      ? '24px'
      : activePopover === 'size'
        ? '76px'
        : '128px';

  return (
    <div
      className="absolute top-[62px] left-3 right-3 z-30 pointer-events-none flex justify-start"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="relative pointer-events-auto max-w-full">
        {/* Upward caret triangle */}
        <div
          className="absolute -top-[6px] w-3 h-3 rotate-45 bg-[#23273b]/92 border-l border-t border-white/25"
          style={{ left: caretLeft }}
          aria-hidden="true"
        />

        {/* Popover surface */}
        <div className="relative bg-[#23273b]/92 backdrop-blur-xl border border-white/22 rounded-2xl shadow-[0_14px_34px_rgba(0,0,0,0.48)] px-3 py-2.5">
          {activePopover === 'brush' && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar" role="radiogroup" aria-label="Brush style">
              {BRUSH_LIST.map((item) => {
                const selected = brush === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={item.label}
                    title={item.label}
                    onClick={() => {
                      onSelectBrush(item.id);
                      onClose();
                    }}
                    className={`flex flex-col items-center justify-center min-w-[46px] min-h-[46px] rounded-xl transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80`}
                  >
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-150 ${
                        selected
                          ? 'bg-white shadow-md scale-105'
                          : 'bg-white/8 border border-white/65 hover:bg-white/18'
                      }`}
                    >
                      <BrushIcon brush={item.id} selected={selected} className="w-6 h-6" />
                    </span>
                    <span className="mt-1 text-[10px] font-medium text-white/80 whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activePopover === 'size' && (
            <div className="flex items-center gap-3.5 px-1.5 py-1.5 w-[240px] sm:w-[270px]">
              {/* Min dot preview */}
              <span
                className="w-2 h-2 rounded-full shrink-0 opacity-75"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              <input
                type="range"
                min={4}
                max={26}
                step={1}
                value={size}
                aria-label="Brush thickness"
                onChange={(e) => onChangeSize(Number(e.target.value))}
                className="lm-slider flex-1 h-8"
              />
              {/* Live scaled dot preview */}
              <div className="w-7 h-7 flex items-center justify-center shrink-0" aria-hidden="true">
                <span
                  className="rounded-full transition-all duration-100 border border-white/30"
                  style={{
                    width: `${Math.max(6, Math.min(26, size))}px`,
                    height: `${Math.max(6, Math.min(26, size))}px`,
                    backgroundColor: color,
                  }}
                />
              </div>
            </div>
          )}

          {activePopover === 'color' && (
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar max-w-[calc(100vw-48px)] sm:max-w-[460px] py-0.5 px-0.5">
              {/* Custom rainbow color wheel button */}
              <button
                type="button"
                aria-label="Custom color"
                title="Custom color"
                onClick={() => customColorInputRef.current?.click()}
                className="relative w-9 h-9 rounded-full shrink-0 border-2 border-white/90 shadow-sm transition-transform duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                style={{
                  background:
                    'conic-gradient(from 0deg, #ff3b30, #ff9500, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff2d55, #ff3b30)',
                }}
              >
                <input
                  ref={customColorInputRef}
                  type="color"
                  value={color}
                  onChange={(e) => onSelectColor(e.target.value)}
                  className="sr-only"
                  aria-label="Pick custom color"
                />
              </button>

              {COLOR_SWATCHES.map((swatch) => {
                const selected = color.toLowerCase() === swatch.hex.toLowerCase();
                const light = isLightHex(swatch.hex);
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    aria-label={swatch.label}
                    aria-pressed={selected}
                    title={swatch.label}
                    onClick={() => {
                      onSelectColor(swatch.hex);
                      onClose();
                    }}
                    className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center border-2 transition-transform duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      selected ? 'border-white scale-105 shadow-md' : 'border-white/80 hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {selected && (
                      <Check
                        className={`w-4 h-4 stroke-[2.8] ${light ? 'text-[#141418]' : 'text-white'}`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface BackgroundTrayProps {
  open: boolean;
  background: BackgroundState;
  onSelectPreset: (presetId: string) => void;
  onPickPhotoClick: () => void;
}

/**
 * Horizontal background switcher tray sliding directly above the minimal bottom bar,
 * modeled directly after Screenshot 5. Offers device photo upload + solid dark/black + curated gradients.
 */
export const BackgroundTray: React.FC<BackgroundTrayProps> = ({
  open,
  background,
  onSelectPreset,
  onPickPhotoClick,
}) => {
  if (!open) return null;

  return (
    <div
      className="absolute bottom-0 left-0 right-0 z-30 px-3 pb-2.5 pt-3 bg-gradient-to-t from-black/60 via-black/35 to-transparent"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {/* Device Photo Tile */}
        <button
          type="button"
          onClick={onPickPhotoClick}
          aria-label="Choose photo from device"
          title="Photo from device"
          className={`relative w-12 h-12 rounded-xl shrink-0 flex flex-col items-center justify-center overflow-hidden border-2 transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            background.mode === 'photo'
              ? 'border-white shadow-md'
              : 'border-white/45 bg-black/55 backdrop-blur-md hover:border-white/80'
          }`}
        >
          {background.mode === 'photo' && background.photoUrl ? (
            <>
              <img
                src={background.photoUrl}
                alt="Selected background"
                className="w-full h-full object-cover"
              />
              <span className="absolute inset-0 bg-black/30 flex items-center justify-center">
                <ImagePlus className="w-4 h-4 text-white drop-shadow" aria-hidden="true" />
              </span>
            </>
          ) : (
            <>
              <ImagePlus className="w-4 h-4 text-white" aria-hidden="true" />
              <span className="text-[9px] font-medium text-white/90 mt-0.5 leading-none">Photo</span>
            </>
          )}
        </button>

        {/* Solid colors & classic Samsung Live Message gradients */}
        {BACKGROUND_PRESETS.map((preset) => {
          const isSelected = background.mode === 'preset' && background.presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-label={`${preset.label} background`}
              aria-pressed={isSelected}
              title={preset.label}
              onClick={() => onSelectPreset(preset.id)}
              className={`relative w-12 h-12 rounded-xl shrink-0 flex items-center justify-center border-2 transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isSelected ? 'border-white scale-[1.03] shadow-lg' : 'border-white/30 hover:border-white/65'
              }`}
              style={{ background: getPresetCssBackground(preset) }}
            >
              {isSelected && (
                <Check
                  className={`w-4 h-4 stroke-[2.8] ${preset.isLight ? 'text-[#141418]' : 'text-white drop-shadow'}`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
