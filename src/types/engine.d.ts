declare module "../engine/scene.js" {
  export const Tree: {
    new (): {
      count: number;
      metres: number;
      grow: (count: number) => void;
      pos: (id: number) => { a: number; y: number; r: number };
    };
    countFor: (metres: number) => number;
  };
  export const UNIT_M: number;
  export class Scene {
    constructor(canvas: HTMLCanvasElement, callbacks: Record<string, unknown>);
    [key: string]: unknown;
  }
}

declare module "../engine/sound.js" {
  export let muted: boolean;
  export function bell(step: number, at?: number, loud?: number): void;
  export function fanfare(): void;
  export function whirl(speed: number): void;
  export function toggle(): boolean;
}

declare module "../engine/art.js" {
  export const COLORS: string[];
  export const COLOR_NAMES: string[];
  export const SHAPES: string[];
  export const DEFAULT_COLOR: number[];
  export function pack<T extends { s: number; c: number; k: number[][] }>(art: T): T;
  export function unpack<T extends { s: number; c: number; k: number[][] }>(art: T): T;
}
