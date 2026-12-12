export type BrushType = 'ink' | 'glow' | 'sparkle' | 'hearts' | 'snow' | 'rainbow';

export interface StrokePoint {
  /** Normalized X coordinate (0..1) relative to canvas width */
  x: number;
  /** Normalized Y coordinate (0..1) relative to canvas height */
  y: number;
  /** Stylus/touch pressure (0.25..1) */
  pressure: number;
  /** Cumulative normalized distance along this stroke */
  dist: number;
}

export interface Stroke {
  id: string;
  brush: BrushType;
  color: string;
  /** Brush size in normalized reference pixels (4..28 at 480px base width) */
  size: number;
  points: StrokePoint[];
  /** Deterministic seed for particle offsets and shimmer phases */
  seed: number;
  /** Total normalized distance of this stroke */
  totalDist: number;
}

export type BackgroundPreset =
  | {
      id: string;
      kind: 'solid';
      label: string;
      color: string;
      isLight?: boolean;
    }
  | {
      id: string;
      kind: 'gradient';
      label: string;
      from: string;
      via?: string;
      to: string;
      angle?: number;
      isLight?: boolean;
    };

export interface BackgroundState {
  mode: 'preset' | 'photo';
  presetId: string;
  photoUrl: string | null;
}

export type ActivePopover = null | 'brush' | 'size' | 'color' | 'background';

export const BRUSH_LIST: { id: BrushType; label: string }[] = [
  { id: 'ink', label: 'Ink' },
  { id: 'glow', label: 'Glow' },
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'snow', label: 'Frost' },
  { id: 'rainbow', label: 'Rainbow' },
];

export const COLOR_SWATCHES: { hex: string; label: string }[] = [
  { hex: '#FFE600', label: 'Yellow' },
  { hex: '#FF3E78', label: 'Rose Pink' },
  { hex: '#FF5B37', label: 'Coral' },
  { hex: '#00C875', label: 'Emerald' },
  { hex: '#3DA5FF', label: 'Sky Blue' },
  { hex: '#A855F7', label: 'Violet' },
  { hex: '#00E5FF', label: 'Cyan' },
  { hex: '#FFFFFF', label: 'White' },
  { hex: '#141418', label: 'Black' },
];

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  { id: 'obsidian', kind: 'solid', label: 'Black', color: '#0C0C10' },
  { id: 'charcoal', kind: 'solid', label: 'Charcoal', color: '#1D1F28' },
  {
    id: 'samsung-aurora',
    kind: 'gradient',
    label: 'Aurora',
    from: '#4776FF',
    via: '#7C5CFA',
    to: '#C43EF2',
    angle: 145,
  },
  {
    id: 'ocean-teal',
    kind: 'gradient',
    label: 'Ocean',
    from: '#16C79A',
    to: '#2F6CE5',
    angle: 140,
  },
  {
    id: 'lime-glow',
    kind: 'gradient',
    label: 'Citrus',
    from: '#B9E800',
    to: '#F2E500',
    angle: 145,
    isLight: true,
  },
  {
    id: 'rose-sunset',
    kind: 'gradient',
    label: 'Rose',
    from: '#FF8A9B',
    to: '#F04E78',
    angle: 145,
  },
  {
    id: 'amber-coral',
    kind: 'gradient',
    label: 'Sunset',
    from: '#FFAD33',
    to: '#FF5B6B',
    angle: 145,
  },
  {
    id: 'plum-dusk',
    kind: 'gradient',
    label: 'Plum',
    from: '#7C579E',
    to: '#3E2B61',
    angle: 150,
  },
  {
    id: 'mist-steel',
    kind: 'gradient',
    label: 'Mist',
    from: '#9BA9C4',
    to: '#62769B',
    angle: 145,
  },
  {
    id: 'midnight-ink',
    kind: 'gradient',
    label: 'Midnight',
    from: '#25283D',
    to: '#0E101A',
    angle: 150,
  },
  { id: 'paper-white', kind: 'solid', label: 'White', color: '#F6F7FA', isLight: true },
];

export const DEFAULT_BACKGROUND_ID = 'obsidian';
