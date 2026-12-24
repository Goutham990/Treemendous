export type Stroke = number[];

export interface OrnamentArt {
  s: number;
  c: number;
  k: Stroke[];
}

export interface Ornament {
  id: number;
  name: string;
  message: string;
  country?: string;
  jingles: number;
  art: OrnamentArt;
  at: [number, number] | null;
  device?: string;
  reports?: number;
  rung?: boolean;
  createdAt?: number;
}

export interface MineResponse {
  ornaments: Ornament[];
}

export interface StudioLayoutTarget {
  x: number;
  y: number;
  size: number;
}

export interface StudioState {
  art: OrnamentArt;
  dirty: boolean;
  turn: number;
  turnV: number;
  want: number;
  sq: number;
  sqV: number;
  x: number;
  y: number;
  size: number;
  to: StudioLayoutTarget;
  t: number;
  busy: boolean;
}

export interface DraftState {
  c: number;
  k: Stroke[];
  dipped: boolean;
  steps: Array<() => void>;
}
