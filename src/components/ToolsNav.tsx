interface ToolsNavProps {
  muted: boolean;
  snowing: boolean;
  showHome: boolean;
  onToggleSound: () => void;
  onToggleSnow: () => void;
  onGoHome: () => void;
}

export function ToolsNav({
  muted,
  snowing,
  showHome,
  onToggleSound,
  onToggleSnow,
  onGoHome,
}: ToolsNavProps) {
  const snowLabel = snowing ? "Stop the snow" : "Make it snow";
  return (
    <nav id="tools" aria-label="View">
      <button
        id="sound"
        type="button"
        className="round"
        aria-label={muted ? "Turn sound on" : "Turn sound off"}
        title={muted ? "Turn sound on" : "Turn sound off"}
        onClick={onToggleSound}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 9v6h4l6 5V4L7 9z" />
          {muted ? (
            <path
              d="m16 9 5 6m0-6-5 6"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}
        </svg>
      </button>

      <button
        id="snow"
        type="button"
        className="round"
        aria-label={snowLabel}
        title={snowLabel}
        aria-pressed={snowing}
        onClick={onToggleSnow}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.4 4 12 6.4 14.6 4M9.4 20l2.6-2.4 2.6 2.4M3.4 11l3.4-1L6 6.4M20.6 13l-3.4 1 .8 3.6M3.4 13l3.4 1-.8 3.6M20.6 11l-3.4-1 .8-3.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <button
        id="home"
        type="button"
        className="round"
        aria-label="See the whole tree"
        title="See the whole tree"
        hidden={!showHome}
        onClick={onGoHome}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 5 12h3l-4 6h7v3h2v-3h7l-4-6h3z" />
        </svg>
      </button>
    </nav>
  );
}
