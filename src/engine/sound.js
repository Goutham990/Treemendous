import { store } from "./api.js";
let ac, out;
export let muted = store.get("muted") === "1";
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

function ready() {
  if (muted) return false;
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
    ac = new A(); out = ac.createGain(); out.gain.value = 0.22;
    const d = ac.createDelay(1), f = ac.createGain(), w = ac.createGain();
    d.delayTime.value = 0.23; f.gain.value = 0.32; w.gain.value = 0.35;
    out.connect(ac.destination); out.connect(d); d.connect(f).connect(d); d.connect(w).connect(ac.destination);
  }
  if (ac.state === "suspended") ac.resume();
  return true;
}
export function bell(step, at = 0, loud = 1) {
  if (!ready()) return;
  const t = ac.currentTime + at, f = 523.25 * 2 ** (SCALE[((step % 10) + 10) % 10] / 12);
  for (const [m, v, len] of [[1, 0.6, 1.5], [2.76, 0.22, 0.7], [5.4, 0.1, 0.35]]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f * m; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
  }
}
export const fanfare = () => [0, 2, 4, 5, 7, 9].forEach((n, i) => bell(n, i * 0.1, 0.8));
export function whirl(speed) { const n = Math.min(9, 2 + Math.round(speed * 2)); for (let i = 0; i < n; i++) bell(Math.floor(Math.random() * 10), i * 0.07 + Math.random() * 0.05, 0.25); }
export function toggle() { muted = !muted; store.set("muted", muted ? "1" : "0"); if (muted) ac?.suspend(); else bell(4); return muted; }
