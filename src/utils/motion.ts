import { COLORS } from "../engine/art.js";

export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function popElement(el: HTMLElement | null, k = 1): void {
  if (!el || prefersReducedMotion() || typeof el.animate !== "function") return;
  el.animate(
    [
      { scale: "1 1" },
      { scale: `${1 + 0.14 * k} ${1 - 0.12 * k}`, offset: 0.2 },
      { scale: `${1 - 0.08 * k} ${1 + 0.1 * k}`, offset: 0.45 },
      { scale: `${1 + 0.04 * k} ${1 - 0.03 * k}`, offset: 0.7 },
      { scale: "1 1" },
    ],
    { duration: 520, easing: "ease-out" },
  );
}

export function launchConfetti(): void {
  if (prefersReducedMotion()) return;
  const palette = [0, 1, 2, 3, 6, 8, 9];
  for (let i = 0; i < 46; i++) {
    const piece = document.createElement("i");
    const angle = Math.random() * Math.PI * 2;
    const speed = 130 + Math.random() * 270;
    const size = 8 + Math.random() * 12;
    piece.className = "bit";
    piece.style.cssText = `width:${size}px;height:${
      size * (i % 3 ? 1 : 0.5)
    }px;background:${COLORS[palette[i % palette.length]]};border-radius:${
      i % 3 ? "50%" : "3px"
    }`;
    document.body.append(piece);
    const x = Math.cos(angle) * speed;
    const y = Math.sin(angle) * speed - 130;
    piece.animate(
      [
        { transform: "translate(0,0) scale(0)" },
        {
          transform: `translate(${x * 0.8}px,${y}px) scale(1.25) rotate(${
            angle * 90
          }deg)`,
          offset: 0.35,
          easing: "cubic-bezier(.4,0,.9,.6)",
        },
        {
          transform: `translate(${x}px,${y + 420}px) scale(.5) rotate(${
            angle * 260
          }deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 1500 + Math.random() * 700,
        easing: "cubic-bezier(.1,.8,.3,1)",
      },
    ).onfinish = () => piece.remove();
  }
}

export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));
