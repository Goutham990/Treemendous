import { pack, unpack } from "../engine/art.js";
import { createSeedOrnaments } from "./seedData";
import { deviceId, store } from "./storage";
import type { MineResponse, Ornament, OrnamentArt } from "../types/ornament";

const DB_KEY = "treemendous.ornaments.v1";
const REPORTED_KEY = "treemendous.reported.v1";
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || "";
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined)?.trim() || "";

export const isRemoteBackend = Boolean(SUPABASE_URL && SUPABASE_KEY);
export { SUPABASE_URL, SUPABASE_KEY };

function loadLocalDb(): Ornament[] {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    /* ignore corrupt storage */
  }
  const seed = createSeedOrnaments();
  saveLocalDb(seed);
  return seed;
}

function saveLocalDb(items: Ornament[]): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(items));
  } catch {
    /* ignore quota errors */
  }
}

function loadReported(): Set<number> {
  try {
    const raw = localStorage.getItem(REPORTED_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveReported(set: Set<number>): void {
  try {
    localStorage.setItem(REPORTED_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
}

function sanitize(input: string, maxLen: number): string {
  return input.trim().replace(/\s+/g, " ").slice(0, maxLen);
}

function toPublic(o: Ornament): Ornament {
  const { device: _d, reports: _r, ...rest } = o;
  return { ...rest, art: unpack(rest.art) };
}

async function remoteRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/tree_${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        apikey: SUPABASE_KEY,
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout?.(20000),
    });
  } catch {
    throw new Error("Can’t reach the tree. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.code === "P0001"
        ? data.message
        : "The tree didn’t answer. Try again in a moment.",
    );
  }
  return data as T;
}

export async function getCount(): Promise<number> {
  if (isRemoteBackend) return remoteRpc<number>("count");
  const db = loadLocalDb();
  return db.length;
}

export async function pickOrnaments(ids: number[]): Promise<Ornament[]> {
  const cleanIds = ids.filter((id) => Number.isInteger(id) && id > 0);
  if (!cleanIds.length) return [];
  if (isRemoteBackend) return remoteRpc<Ornament[]>("pick", { p_ids: cleanIds });
  const db = loadLocalDb();
  const idSet = new Set(cleanIds);
  return db
    .filter((o) => idSet.has(o.id) && (o.reports ?? 0) < 3)
    .map(toPublic);
}

export async function getMovedOrnaments(from: number, to: number): Promise<Ornament[]> {
  if (isRemoteBackend) {
    return remoteRpc<Ornament[]>("moved", { p_from: from, p_to: to });
  }
  const db = loadLocalDb();
  return db
    .filter(
      (o) =>
        o.at !== null &&
        o.at[1] >= from &&
        o.at[1] < to &&
        (o.reports ?? 0) < 3,
    )
    .map(toPublic);
}

export async function hangOrnament(payload: {
  name: string;
  message: string;
  art: OrnamentArt;
}): Promise<Ornament> {
  const name = sanitize(payload.name, 20);
  const message = sanitize(payload.message, 60);
  if (!name) throw new Error("Add a first name or nickname.");

  const packed = pack(
    payload.art.k.length
      ? payload.art
      : { ...payload.art, k: [[payload.art.c, 5, 0, 0]] },
  );

  if (isRemoteBackend) {
    return remoteRpc<Ornament>("hang", {
      p_device: deviceId,
      p_name: name,
      p_message: message,
      p_art: packed,
    });
  }

  const db = loadLocalDb();
  const nextId = db.length ? Math.max(...db.map((o) => o.id)) + 1 : 1;
  const created: Ornament = {
    id: nextId,
    name,
    message,
    country: guessLocaleRegion(),
    jingles: 0,
    art: packed,
    at: null,
    device: deviceId,
    reports: 0,
    createdAt: Date.now(),
  };
  db.push(created);
  saveLocalDb(db);
  return toPublic(created);
}

export async function moveOrnament(
  id: number,
  a: number,
  y: number,
): Promise<void> {
  if (isRemoteBackend) {
    await remoteRpc("move", { p_device: deviceId, p_id: id, p_a: a, p_y: y });
    return;
  }
  const db = loadLocalDb();
  const target = db.find((o) => o.id === id);
  if (!target) throw new Error("That ornament could not be found.");
  if (target.device !== deviceId) {
    throw new Error("You can only move your own ornaments.");
  }
  target.at = [Number(a.toFixed(4)), Number(y.toFixed(4))];
  saveLocalDb(db);
}

export async function jingleOrnament(id: number): Promise<number> {
  if (isRemoteBackend) {
    return remoteRpc<number>("jingle", { p_id: id });
  }
  const db = loadLocalDb();
  const target = db.find((o) => o.id === id);
  if (!target) throw new Error("That ornament was taken down.");
  target.jingles = (target.jingles || 0) + 1;
  saveLocalDb(db);
  return target.jingles;
}

export async function reportOrnament(id: number): Promise<void> {
  if (isRemoteBackend) {
    await remoteRpc("report", { p_id: id });
    return;
  }
  const reported = loadReported();
  if (reported.has(id)) return;
  reported.add(id);
  saveReported(reported);

  const db = loadLocalDb();
  const target = db.find((o) => o.id === id);
  if (target) {
    target.reports = (target.reports ?? 0) + 1;
    saveLocalDb(db);
  }
}

export async function getMine(): Promise<MineResponse> {
  if (isRemoteBackend) {
    return remoteRpc<MineResponse>("mine", { p_device: deviceId });
  }
  const db = loadLocalDb();
  const ornaments = db
    .filter((o) => o.device === deviceId && (o.reports ?? 0) < 3)
    .map(toPublic);
  return { ornaments };
}

function guessLocaleRegion(): string {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale;
    const parts = loc.split("-");
    if (parts.length >= 2 && parts[1].length === 2) {
      return parts[1].toUpperCase();
    }
  } catch {
    /* ignore */
  }
  return "IN";
}

export { store, deviceId };
