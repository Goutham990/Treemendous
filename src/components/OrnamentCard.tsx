import { useEffect, useRef } from "react";
import {
  capitalize,
  countryFlag,
  countryName,
  formatNumber,
  shapeKind,
} from "../utils/format";
import type { Ornament } from "../types/ornament";

interface OrnamentCardProps {
  ornament: Ornament | null;
  isOwn: boolean;
  jinglePulse: number;
  renderPortrait: (
    ctx: CanvasRenderingContext2D,
    art: Ornament["art"],
    x: number,
    y: number,
    size: number,
  ) => void;
  onClose: () => void;
  onJingle: () => void;
  onShare: () => void;
  onReport: () => void;
}

export function OrnamentCard({
  ornament,
  isOwn,
  jinglePulse,
  renderPortrait,
  onClose,
  onJingle,
  onShare,
  onReport,
}: OrnamentCardProps) {
  const artCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!ornament || !artCanvasRef.current) return;
    const ctx = artCanvasRef.current.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 480, 480);
    renderPortrait(ctx, ornament.art, 0, 0, 480);
  }, [ornament, renderPortrait]);

  useEffect(() => {
    if (!jinglePulse || !artCanvasRef.current) return;
    const el = artCanvasRef.current;
    el.classList.remove("hit");
    void el.offsetWidth;
    el.classList.add("hit");
  }, [jinglePulse]);

  if (!ornament) return null;

  const meta =
    capitalize(shapeKind(ornament)) +
    (ornament.country
      ? ` from ${countryName(ornament.country)} ${countryFlag(ornament.country)}`
      : "");

  const jingleText = ornament.jingles
    ? `Jingle ${formatNumber(ornament.jingles)}`
    : "Jingle";

  return (
    <section id="card" aria-label="Ornament">
      <button
        type="button"
        className="x"
        id="cardx"
        aria-label="Close"
        onClick={onClose}
      />
      <div id="cardbody">
        <canvas ref={artCanvasRef} id="cardart" width={480} height={480} />
        <div>
          <h2 id="cardname">{ornament.name}</h2>
          <p id="cardmsg">{ornament.message}</p>
          <p id="cardmeta">{meta}</p>
          <p id="cardown" hidden={!isOwn}>
            It’s yours. Drag it to move it.
          </p>
        </div>
      </div>
      <div className="row">
        <button
          type="button"
          id="jingle"
          className="jingle"
          aria-label={`Jingle this ornament. Jingled ${ornament.jingles} times.`}
          onClick={onJingle}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2a2 2 0 0 0-2 2c-3 1-4 3.5-4 7 0 4-1 5-3 7h18c-2-2-3-3-3-7 0-3.5-1-6-4-7a2 2 0 0 0-2-2zM9.5 19.5a2.5 2.5 0 0 0 5 0z" />
          </svg>
          <span id="jn">{jingleText}</span>
        </button>
        <button type="button" id="share" className="plain" onClick={onShare}>
          Share
        </button>
        <button
          type="button"
          id="report"
          className="quiet"
          hidden={isOwn}
          onClick={onReport}
        >
          Report
        </button>
      </div>
    </section>
  );
}
