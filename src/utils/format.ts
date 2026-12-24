import { SHAPES } from "../engine/art.js";
import type { Ornament } from "../types/ornament";

export const formatNumber = (n: number): string => n.toLocaleString("en");

export const countryFlag = (cc?: string): string => {
  if (!cc || cc.length !== 2) return "";
  return String.fromCodePoint(
    ...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)),
  );
};

let displayNames: Intl.DisplayNames | null = null;
try {
  displayNames = new Intl.DisplayNames(["en"], { type: "region" });
} catch {
  displayNames = null;
}

export const countryName = (cc?: string): string => {
  if (!cc) return "";
  try {
    return displayNames?.of(cc.toUpperCase()) ?? cc;
  } catch {
    return cc;
  }
};

export const shapeKind = (o: Pick<Ornament, "art">): string =>
  (SHAPES[o.art.s] ?? "Bauble").toLowerCase();

export const capitalize = (s: string): string =>
  s ? s[0].toUpperCase() + s.slice(1) : s;

export const safeArt = (art: { s?: number; c?: number; k?: number[][] }) => ({
  s: Math.max(0, Math.min(SHAPES.length - 1, Number(art.s) | 0)),
  c: Math.max(0, Math.min(9, Number(art.c) | 0)),
  k: Array.isArray(art.k) ? art.k : [],
});
