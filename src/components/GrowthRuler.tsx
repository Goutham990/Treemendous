import { useEffect, useRef } from "react";
import { RULER_STOPS } from "../constants/milestones";
import { popElement, prefersReducedMotion } from "../utils/motion";

interface GrowthRulerProps {
  visible: boolean;
  progress: number;
}

export function GrowthRuler({ visible, progress }: GrowthRulerProps) {
  const sapRef = useRef<HTMLElement>(null);
  const tipRef = useRef<SVGSVGElement>(null);
  const stopRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stateRef = useRef({ climbed: 0, page: 0, climbId: 0, past: new Set<number>() });

  useEffect(() => {
    const st = stateRef.current;
    const ruleHeight = sapRef.current?.parentElement;
    if (!ruleHeight) return;

    const pageOf = (v: number) =>
      Math.min(RULER_STOPS.length - 5, Math.floor((v + 1e-6) / 4) * 4);

    const draw = (v: number, speed = 0) => {
      RULER_STOPS.forEach((_, k) => {
        const el = stopRefs.current[k];
        if (!el) return;
        const u = (k - st.page) / 4;
        const isPast = v >= k - 0.001;
        el.style.bottom = `${u * 100}%`;
        el.style.opacity = String(Math.max(0, 1 - Math.max(0, -u, u - 1) * 9));
        if (isPast !== st.past.has(k)) {
          el.classList.toggle("past", isPast);
          if (isPast && speed > 0) {
            popElement(el, 1.4);
            popElement(tipRef.current as unknown as HTMLElement, 2.4);
          }
          if (isPast) st.past.add(k);
          else st.past.delete(k);
        }
      });

      const pct = `${Math.max(0, Math.min(1, (v - st.page) / 4)) * 100}%`;
      const stretch = Math.min(0.3, speed * 0.16);
      if (sapRef.current) sapRef.current.style.height = pct;
      if (tipRef.current) {
        tipRef.current.style.bottom = pct;
        tipRef.current.style.transform = `scale(${1 - stretch * 0.6}, ${1 + stretch})`;
      }
    };

    const to = progress;
    const from = st.climbed;
    const myClimb = ++st.climbId;

    if (prefersReducedMotion() || Math.abs(to - from) < 1e-4) {
      st.climbed = to;
      st.page = pageOf(to);
      draw(to);
      return;
    }

    const duration = Math.min(4.5, 1.1 + 0.55 * Math.abs(to - from));
    const t0 = performance.now() + (from === 0 ? 1200 : 250);
    let last = t0;
    let turnFrom = st.page;
    let turnTo = st.page;
    let turnAt = 0;

    let raf = 0;
    const step = (t: number) => {
      if (myClimb !== st.climbId) return;
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      const k = Math.max(0, Math.min(1, (t - t0) / 1000 / duration));
      const v = from + (to - from) * (k * k * (3 - 2 * k));
      const p = pageOf(v);
      last = Math.max(last, t);
      if (p !== turnTo) {
        turnFrom = st.page;
        turnTo = p;
        turnAt = t;
      }
      const e = Math.min(1, (t - turnAt) / 1300);
      st.page = turnFrom + (turnTo - turnFrom) * e * e * (3 - 2 * e);
      const speed = dt ? (v - st.climbed) / dt : 0;
      st.climbed = v;
      draw(v, speed);
      if (k < 1 || st.page !== p) raf = requestAnimationFrame(step);
      else draw(v);
    };

    draw(from);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [progress]);

  return (
    <aside id="grown" aria-hidden="true" hidden={!visible}>
      <h2>
        Treemendous
        <br />
        growth
      </h2>
      <div id="rule">
        <i id="sap" ref={sapRef} />
        <svg id="tip" ref={tipRef} viewBox="0 0 24 24">
          <path d="m12 1.8 3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.4l-6.4 3.7 1.6-7.1L1.8 9.2 9 8.4z" />
        </svg>
        {RULER_STOPS.map((label, k) => (
          <span
            key={label}
            ref={(el) => {
              stopRefs.current[k] = el;
            }}
          >
            {label}
          </span>
        ))}
      </div>
    </aside>
  );
}
