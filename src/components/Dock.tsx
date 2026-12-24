import { formatNumber } from "../utils/format";

interface DockProps {
  count: number;
  showSurprise: boolean;
  onHang: () => void;
  onSurprise: () => void;
}

export function Dock({ count, showSurprise, onHang, onSurprise }: DockProps) {
  return (
    <footer id="dock">
      <p id="tally" hidden={!count}>
        <b id="hungcount">{formatNumber(count)}</b>{" "}
        <span>{count === 1 ? "ornament hung!" : "ornaments hung!"}</span>
      </p>
      <button id="hang" type="button" className="cta" onClick={onHang}>
        {count ? "Hang an ornament" : "Hang the very first one"}
      </button>
      <button
        id="surprise"
        type="button"
        className="side"
        hidden={!showSurprise}
        onClick={onSurprise}
      >
        Surprise me
      </button>
    </footer>
  );
}
