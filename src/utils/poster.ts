import { shapeKind } from "./format";
import type { Ornament } from "../types/ornament";

export interface PosterRenderer {
  portrait: (
    ctx: CanvasRenderingContext2D,
    art: Ornament["art"],
    x: number,
    y: number,
    size: number,
  ) => void;
}

export async function renderSharePoster(
  canvas: HTMLCanvasElement,
  renderer: PosterRenderer,
  ornament: Ornament,
  heightLabel: string,
): Promise<Blob | null> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  await document.fonts?.ready;

  const grad = ctx.createLinearGradient(0, 0, 0, 1350);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#eef0f1");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1350);

  ctx.fillStyle = "#1b1f22";
  renderer.portrait(ctx, ornament.art, 160, 60, 760);

  ctx.textAlign = "center";
  ctx.font = '700 96px "Instrument Sans", sans-serif';
  ctx.fillText(`${ornament.name}’s ${shapeKind(ornament)}`, 540, 940, 980);

  ctx.font = '600 44px "Instrument Sans", sans-serif';
  ctx.fillText("helped the Treemendous tree reach", 540, 1025, 980);

  ctx.font = '700 80px "Instrument Sans", sans-serif';
  ctx.fillText(heightLabel, 540, 1130, 980);

  ctx.font = '600 38px "Instrument Sans", sans-serif';
  ctx.fillText(window.location.host || "treemendous.app", 540, 1260, 980);

  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png"),
  );
}
