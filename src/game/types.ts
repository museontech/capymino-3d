export type AnimalTheme = 'capybara' | 'corgi' | 'frog';

export type ExpressionState = 'idle' | 'grabbed' | 'happy' | 'angry';

export type CellCoord = [number, number]; // [col, row]

export interface PieceBlueprint {
  id: string;
  label: string;
  /** Solution grid coordinates [col, row] on the level board */
  solutionCells: CellCoord[];
  /** Variant index for color/accessory diversity within a theme */
  variantIndex: number;
  /** Starting rotation in 90-deg steps (0..3) away from solution */
  startRot: number;
  /** Starting tray side: left | right | top | bottom */
  traySide: 'left' | 'right' | 'top' | 'bottom';
  /** Offset along that tray side */
  traySlot: number;
}

export interface LevelDef {
  id: number;
  title: string;
  subtitle: string;
  cols: number;
  rows: number;
  blocked: CellCoord[];
  obstacleStyle?: 'none' | 'cushion' | 'yuzu-tub' | 'lotus-pond';
  pieces: PieceBlueprint[];
}

export interface ThemeMeta {
  id: AnimalTheme;
  brandTitle: string;
  shortLabel: string;
  emoji: string;
  tagline: string;
  rugBase: string;
  rugStripe: string;
  rugBorder: string;
  bgTint: number;
  particleEmoji: string[];
}

export const THEME_META: Record<AnimalTheme, ThemeMeta> = {
  capybara: {
    id: 'capybara',
    brandTitle: 'CAPYMINO 3D',
    shortLabel: 'Capybaras',
    emoji: '🍊',
    tagline: 'Squishy Onsen Capybara Grid Puzzle',
    rugBase: '#f6a7bd',
    rugStripe: '#fce4ec',
    rugBorder: '#c95c7c',
    bgTint: 0x241914,
    particleEmoji: ['🍊', '✨', '💤', '💛'],
  },
  corgi: {
    id: 'corgi',
    brandTitle: 'CORGIMINO 3D',
    shortLabel: 'Corgi Loaves',
    emoji: '🐶',
    tagline: 'Chonky Squishy Corgi Loaf Grid Puzzle',
    rugBase: '#99d9c8',
    rugStripe: '#e5f8f2',
    rugBorder: '#4f9a86',
    bgTint: 0x16221e,
    particleEmoji: ['🐾', '✨', '🍞', '💛'],
  },
  frog: {
    id: 'frog',
    brandTitle: 'FROGMINO 3D',
    shortLabel: 'Frogs & Axolotls',
    emoji: '🐸',
    tagline: 'Bouncy Jelly Frog & Axolotl Grid Puzzle',
    rugBase: '#b8e09e',
    rugStripe: '#ecf8e4',
    rugBorder: '#5f9446',
    bgTint: 0x172116,
    particleEmoji: ['🪷', '✨', '💧', '💚'],
  },
};

export interface HudSnapshot {
  theme: AnimalTheme;
  levelIndex: number;
  totalLevels: number;
  levelTitle: string;
  levelSubtitle: string;
  placedCount: number;
  totalPieces: number;
  filledCells: number;
  totalCells: number;
  moves: number;
  solved: boolean;
  muted: boolean;
  viralMode: boolean;
  customModelName: string | null;
  toastText: string;
}
