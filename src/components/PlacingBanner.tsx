interface PlacingBannerProps {
  visible: boolean;
  shapeLabel: string;
  onShare: () => void;
}

export function PlacingBanner({ visible, shapeLabel, onShare }: PlacingBannerProps) {
  return (
    <div id="placing" role="status" hidden={!visible}>
      <p>
        <b id="hungn">Your {shapeLabel} is up.</b>{" "}
        <span>Drag it if you’d like it somewhere else.</span>
      </p>
      <div className="pair">
        <button type="button" className="cta" id="placed" onClick={onShare}>
          Share it
        </button>
        <a
          className="coffee"
          href="https://buymeacoffee.com/samritha"
          target="_blank"
          rel="noopener noreferrer"
        >
          <i>☕</i> Buy me a coffee
        </a>
      </div>
    </div>
  );
}
