import type * as THREE from 'three';

export type AnimalTheme = 'capybara' | 'corgi' | 'frog';

export type ExpressionState = 'idle' | 'grabbed' | 'happy' | 'angry';

export type CustomModelStyle = 'bend' | 'plush' | 'squad' | 'showcase';
export type CustomModelPose = 'cozy' | 'flat' | 'upright';

export type CellCoord = [number, number]; // [col, row]

export interface CustomModelConfig {
  model: THREE.Object3D;
  name: string;
  style: CustomModelStyle;
  pose: CustomModelPose;
  rotDeg: number;
  scale: number;
}

export interface PieceBlueprint {
  id: string;
  label: string;
  solutionCells: CellCoord[];
  variantIndex: number;
  startRot: number;
  traySide: 'left' | 'right' | 'top' | 'bottom';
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
    rugStripe: '#fce8ef',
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
    rugBase: '#95d8c6',
    rugStripe: '#e8faf4',
    rugBorder: '#47947f',
    bgTint: 0x16221e,
    particleEmoji: ['🐾', '✨', '🍞', '💛'],
  },
  frog: {
    id: 'frog',
    brandTitle: 'FROGMINO 3D',
    shortLabel: 'Frogs & Axolotls',
    emoji: '🐸',
    tagline: 'Bouncy Jelly Frog & Axolotl Grid Puzzle',
    rugBase: '#b5de99',
    rugStripe: '#eef9e6',
    rugBorder: '#5a9141',
    bgTint: 0x172116,
    particleEmoji: ['🪷', '✨', '💧', '💚'],
  },
};

export interface PieceSummary {
  id: string;
  label: string;
  cells: number;
  customName: string | null;
}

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
  petMode: boolean;
  customTarget: string;
  customStyle: CustomModelStyle;
  customPose: CustomModelPose;
  customScale: number;
  customModelName: string | null;
  piecesList: PieceSummary[];
  toastText: string;
}
