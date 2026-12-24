interface HudProps {
  heightText: string;
  goalVisible: boolean;
  goalPct: number;
  goalText: string;
}

export function Hud({ heightText, goalVisible, goalPct, goalText }: HudProps) {
  return (
    <header id="hud">
      <h1>
        The Treemendous
        <br />
        tree is <span id="metres">{heightText}</span> tall
      </h1>
      <div id="goal" hidden={!goalVisible}>
        <div
          className="bar"
          id="bar"
          role="progressbar"
          aria-labelledby="goaltext"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={goalPct}
        >
          <i style={{ width: `${goalPct}%` }} />
        </div>
        <p id="goaltext">{goalText}</p>
      </div>
    </header>
  );
}
