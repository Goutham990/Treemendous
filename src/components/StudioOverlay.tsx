import { useCallback, useEffect, useRef, useState } from "react";
import { COLORS, COLOR_NAMES, DEFAULT_COLOR, SHAPES } from "../engine/art.js";
import * as sound from "../engine/sound.js";
import { BRUSH_LABELS, BRUSH_SIZES } from "../constants/milestones";
import { store } from "../services/storage";
import type { DraftState, OrnamentArt, StudioState } from "../types/ornament";

interface StudioBridge {
  getStudio: () => StudioState | null;
  touch: (x: number, y: number) => [number, number] | null;
  bounce: (k?: number) => void;
  portrait: (
    ctx: CanvasRenderingContext2D,
    art: OrnamentArt,
    x: number,
    y: number,
    size: number,
  ) => void;
  openStudio: (art: OrnamentArt) => void;
  closeStudio: () => void;
}

interface StudioOverlayProps {
  open: boolean;
  bridge: StudioBridge;
  onClose: () => void;
  onToast: (message: string) => void;
  onSubmitOrnament: (payload: {
    name: string;
    message: string;
    art: OrnamentArt;
  }) => Promise<void>;
}

interface ActiveStroke {
  id: number;
  spin?: boolean;
  x?: number;
  n: number;
  all: number[][] | null;
}

const makeFreshDrafts = (): DraftState[] =>
  SHAPES.map((_, i) => ({
    c: DEFAULT_COLOR[i] ?? 0,
    k: [],
    dipped: false,
    steps: [],
  }));

export function StudioOverlay({
  open,
  bridge,
  onClose,
  onToast,
  onSubmitOrnament,
}: StudioOverlayProps) {
  const [shapeIdx, setShapeIdx] = useState(0);
  const [colorIdx, setColorIdx] = useState(0);
  const [sizeIdx, setSizeIdx] = useState(1);
  const [mirror, setMirror] = useState(false);
  const [tagging, setTagging] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [name, setName] = useState(() => store.get("name") || "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const thumbRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const draftsRef = useRef<DraftState[]>(makeFreshDrafts());
  const artRef = useRef<OrnamentArt>({ s: 0, c: DEFAULT_COLOR[0], k: [] });
  const dippedRef = useRef(false);
  const stepsRef = useRef<Array<() => void>>([]);
  const activeStrokeRef = useRef<ActiveStroke | null>(null);
  const colorRef = useRef(0);
  const sizeRef = useRef<number>(BRUSH_SIZES[1]);
  const mirrorRef = useRef(false);
  const taggingRef = useRef(false);

  colorRef.current = colorIdx;
  sizeRef.current = BRUSH_SIZES[sizeIdx];
  mirrorRef.current = mirror;
  taggingRef.current = tagging;

  const updateStudioLayout = useCallback(() => {
    const st = bridge.getStudio();
    if (!st) return;
    const narrow = window.innerWidth < 760;
    st.to = taggingRef.current
      ? narrow
        ? { x: 0, y: -0.27, size: 0.34 }
        : { x: -0.16, y: 0, size: 0.6 }
      : narrow
        ? { x: 0, y: -0.2, size: 0.42 }
        : { x: 0, y: -0.045, size: 0.68 };
  }, [bridge]);

  const drawThumbs = useCallback(() => {
    SHAPES.forEach((_, i) => {
      const canvas = thumbRefs.current[i];
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, 144, 144);
      const d = i === artRef.current.s ? artRef.current : draftsRef.current[i];
      bridge.portrait(ctx, { s: i, c: d.c, k: d.k }, 0, 0, 144);
    });
  }, [bridge]);

  const syncUi = useCallback(() => {
    const st = bridge.getStudio();
    if (st) st.dirty = true;
    setCanUndo(stepsRef.current.length > 0);
    setHasStrokes(artRef.current.k.length > 0);
  }, [bridge]);

  const stashCurrent = () => {
    draftsRef.current[artRef.current.s] = {
      c: artRef.current.c,
      k: artRef.current.k,
      dipped: dippedRef.current,
      steps: stepsRef.current,
    };
  };

  useEffect(() => {
    if (!open) return;
    setName((prev) => prev || store.get("name") || "");
    setTagging(false);
    taggingRef.current = false;
    setError("");
    document.body.classList.add("making");
    bridge.openStudio(artRef.current);
    updateStudioLayout();
    const st = bridge.getStudio();
    if (st) st.y = st.to.y;
    drawThumbs();
    syncUi();

    const onResize = () => updateStudioLayout();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      document.body.classList.remove("making");
      bridge.closeStudio();
    };
  }, [open, bridge, drawThumbs, syncUi, updateStudioLayout]);

  const handleUndo = useCallback(() => {
    const fn = stepsRef.current.pop();
    if (!fn) return;
    fn();
    drawThumbs();
    syncUi();
    bridge.bounce(0.4);
  }, [bridge, drawThumbs, syncUi]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (taggingRef.current) {
          setTagging(false);
          taggingRef.current = false;
          updateStudioLayout();
          bridge.bounce();
        } else {
          onClose();
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !taggingRef.current) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, bridge, onClose, handleUndo, updateStudioLayout]);

  const handleSelectShape = (i: number) => {
    if (artRef.current.s === i) {
      bridge.bounce();
      return;
    }
    stashCurrent();
    const next = draftsRef.current[i];
    artRef.current.s = i;
    artRef.current.c = next.c;
    artRef.current.k = next.k;
    dippedRef.current = next.dipped;
    stepsRef.current = next.steps;
    setShapeIdx(i);
    drawThumbs();
    syncUi();
    const st = bridge.getStudio();
    if (st) st.turn = -2.4;
    bridge.bounce(1.3);
    sound.bell(i, 0, 0.5);
  };

  const handleSelectColor = (i: number) => {
    setColorIdx(i);
    sound.bell(i, 0, 0.3);
  };

  const handleFill = () => {
    const oldColor = artRef.current.c;
    const wasDipped = dippedRef.current;
    const currentShape = artRef.current.s;
    stepsRef.current.push(() => {
      artRef.current.c = wasDipped ? oldColor : DEFAULT_COLOR[currentShape];
      dippedRef.current = wasDipped;
    });
    artRef.current.c = colorRef.current;
    dippedRef.current = true;
    drawThumbs();
    syncUi();
    bridge.bounce(1.2);
    sound.bell(colorRef.current);
  };

  const enterTagMode = (on: boolean) => {
    setTagging(on);
    taggingRef.current = on;
    setError("");
    updateStudioLayout();
    bridge.bounce();
    if (on && window.matchMedia("(hover: hover)").matches) {
      requestAnimationFrame(() => nameInputRef.current?.focus());
    }
  };

  const totalInk = () => artRef.current.k.reduce((sum, stroke) => sum + stroke.length, 0);

  const beginStroke = (x: number, y: number, active: ActiveStroke) => {
    const primary = [colorRef.current, sizeRef.current, x, y];
    const strokes = [primary];
    if (mirrorRef.current) strokes.push([colorRef.current, sizeRef.current, 200 - x, y]);
    active.all = strokes;
    artRef.current.k.push(...strokes);
    active.n += strokes.length;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeStrokeRef.current || e.button !== 0 || taggingRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const hit = bridge.touch(e.clientX, e.clientY);
    const st = bridge.getStudio();
    if (!hit) {
      activeStrokeRef.current = { id: e.pointerId, spin: true, x: e.clientX, n: 0, all: null };
      return;
    }
    if (artRef.current.k.length > 190 || totalInk() > 5500) {
      onToast("That’s all the paint it can hold. Undo something to keep going.");
      return;
    }
    if (st) st.busy = true;
    const active: ActiveStroke = { id: e.pointerId, n: 0, all: null };
    activeStrokeRef.current = active;
    beginStroke(hit[0], hit[1], active);
    syncUi();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = activeStrokeRef.current;
    if (!active || active.id !== e.pointerId) {
      if (!active && e.pointerType === "mouse" && stageRef.current) {
        const hit = !taggingRef.current && bridge.getStudio() && bridge.touch(e.clientX, e.clientY);
        stageRef.current.style.cursor = hit ? "crosshair" : "grab";
      }
      return;
    }
    const st = bridge.getStudio();
    if (active.spin && st) {
      const dx = (e.clientX - (active.x ?? e.clientX)) * 0.011;
      active.x = e.clientX;
      st.turn += dx;
      st.want = Math.max(-1.1, Math.min(1.1, st.want + dx));
      return;
    }
    const native = e.nativeEvent as PointerEvent;
    const events = native.getCoalescedEvents?.().length ? native.getCoalescedEvents() : [native];
    for (const q of events) {
      const hit = bridge.touch(q.clientX, q.clientY);
      if (!hit) {
        active.all = null;
        continue;
      }
      if (totalInk() > 5900 || artRef.current.k.length > 197) continue;
      if (!active.all) {
        beginStroke(hit[0], hit[1], active);
        continue;
      }
      const line = active.all[0];
      if (Math.hypot(hit[0] - line[line.length - 2], hit[1] - line[line.length - 1]) < 2.5) {
        continue;
      }
      line.push(hit[0], hit[1]);
      if (active.all[1]) active.all[1].push(200 - hit[0], hit[1]);
    }
    syncUi();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = activeStrokeRef.current;
    if (!active || active.id !== e.pointerId) return;
    const count = active.n;
    if (count > 0) {
      stepsRef.current.push(() => {
        artRef.current.k.splice(-count);
      });
      drawThumbs();
      bridge.bounce(0.35);
    } else {
      const st = bridge.getStudio();
      if (st) st.want = -0.18;
    }
    const st = bridge.getStudio();
    if (st) st.busy = false;
    activeStrokeRef.current = null;
    syncUi();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Add a first name or nickname.");
      nameInputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const payloadArt: OrnamentArt = {
        s: artRef.current.s,
        c: artRef.current.c,
        k: artRef.current.k.map((stroke) => [...stroke]),
      };
      await onSubmitOrnament({ name, message, art: payloadArt });
      draftsRef.current = makeFreshDrafts();
      artRef.current.k = [];
      artRef.current.c = DEFAULT_COLOR[artRef.current.s];
      dippedRef.current = false;
      stepsRef.current = [];
      setMessage("");
      setCanUndo(false);
      setHasStrokes(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not hang ornament.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <section
      id="studio"
      aria-label="Make an ornament"
      className={tagging ? "tagging" : ""}
      style={{ ["--ink-now" as string]: COLORS[colorIdx] }}
    >
      <button
        type="button"
        className="x"
        id="stx"
        aria-label="Close"
        onClick={onClose}
      />

      <div
        id="stage"
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />

      <p id="hint" className={hasStrokes || tagging ? "off" : ""}>
        Paint right on it, or hang it as it is
      </p>

      <div id="shapes" role="group" aria-label="Ornament">
        {SHAPES.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={shapeIdx === i}
            style={{ animationDelay: `${i * 45}ms` }}
            onClick={() => handleSelectShape(i)}
          >
            <canvas
              ref={(el) => {
                thumbRefs.current[i] = el;
              }}
              width={144}
              height={144}
            />
          </button>
        ))}
      </div>

      <div id="colors" role="group" aria-label="Paint">
        {COLORS.map((hex, i) => (
          <button
            key={hex}
            type="button"
            aria-label={COLOR_NAMES[i]}
            title={COLOR_NAMES[i]}
            aria-pressed={colorIdx === i}
            style={{
              ["--c" as string]: hex,
              animationDelay: `${i * 30}ms`,
            }}
            onClick={() => handleSelectColor(i)}
          />
        ))}
      </div>

      <div id="kit">
        <div id="sizes" role="group" aria-label="Brush size">
          {BRUSH_SIZES.map((_, i) => (
            <button
              key={BRUSH_LABELS[i]}
              type="button"
              aria-label={`${BRUSH_LABELS[i]} brush`}
              title={`${BRUSH_LABELS[i]} brush`}
              aria-pressed={sizeIdx === i}
              onClick={() => setSizeIdx(i)}
            >
              <i style={{ width: `${6 + i * 6}px`, height: `${6 + i * 6}px` }} />
            </button>
          ))}
        </div>
        <button type="button" id="fill" onClick={handleFill}>
          Fill
        </button>
        <button
          type="button"
          id="mirror"
          aria-pressed={mirror}
          onClick={() => setMirror((m) => !m)}
        >
          Mirror
        </button>
        <button
          type="button"
          id="undo"
          disabled={!canUndo}
          onClick={handleUndo}
        >
          Undo
        </button>
      </div>

      <button
        type="button"
        className="cta"
        id="next"
        onClick={() => enterTagMode(true)}
      >
        Add a tag
      </button>

      <form id="tag" noValidate hidden={!tagging} onSubmit={handleSubmit}>
        <input
          ref={nameInputRef}
          id="name"
          maxLength={20}
          autoComplete="nickname"
          placeholder="Your name"
          aria-label="Your name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <textarea
          id="message"
          maxLength={60}
          rows={2}
          placeholder="Say something, if you like"
          aria-label="Message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <p id="err" role="alert">
          {error}
        </p>
        <button type="submit" className="cta" id="submit" disabled={submitting}>
          {submitting ? "Hanging it…" : "Hang it on the tree"}
        </button>
        <button
          type="button"
          className="quiet"
          id="back"
          onClick={() => enterTagMode(false)}
        >
          Keep painting
        </button>
        <p className="small">
          Everyone will see this, and you can’t take it down yourself.
        </p>
      </form>
    </section>
  );
}
