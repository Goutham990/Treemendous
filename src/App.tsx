import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Scene, Tree } from "./engine/scene.js";
import * as sound from "./engine/sound.js";
import { GOALS } from "./constants/milestones";
import {
  getCount,
  getMine,
  getMovedOrnaments,
  hangOrnament,
  jingleOrnament,
  moveOrnament,
  pickOrnaments,
  reportOrnament,
  store,
} from "./services/treeApi";
import { broadcastChange, subscribeLive } from "./services/liveSync";
import { formatNumber, safeArt, shapeKind } from "./utils/format";
import { launchConfetti, popElement, wait } from "./utils/motion";
import { Hud } from "./components/Hud";
import { ToolsNav } from "./components/ToolsNav";
import { GrowthRuler } from "./components/GrowthRuler";
import { Dock } from "./components/Dock";
import { PlacingBanner } from "./components/PlacingBanner";
import { OrnamentCard } from "./components/OrnamentCard";
import { StudioOverlay } from "./components/StudioOverlay";
import { ShareDialog } from "./components/ShareDialog";
import { Toast } from "./components/Toast";
import type { Ornament, OrnamentArt, StudioState } from "./types/ornament";

// Type wrapper for the vanilla Three.js Scene instance
interface TreeSceneInstance {
  data: Map<number, Ornament | null>;
  tree: { metres: number; count: number };
  studio: StudioState | null;
  snowing: boolean;
  held: { id: number } | null;
  foot: number;
  reselect: boolean;
  portrait: (
    ctx: CanvasRenderingContext2D,
    art: OrnamentArt,
    x: number,
    y: number,
    size: number,
  ) => void;
  setCount: (n: number, born?: boolean, gold?: boolean) => void;
  addData: (list: Ornament[]) => void;
  landing: (id: number) => number;
  ring: (id: number) => void;
  ripple: (id: number) => void;
  openStudio: (art: OrnamentArt) => void;
  closeStudio: () => void;
  bounce: (k?: number) => void;
  touch: (x: number, y: number) => [number, number] | null;
  home: (now?: boolean) => void;
  homeish: (was: boolean) => boolean;
  visit: (id: number, secs?: number) => Promise<void>;
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<TreeSceneInstance | null>(null);

  const [heightText, setHeightText] = useState("…");
  const [count, setCountState] = useState(0);
  const [goalVisible, setGoalVisible] = useState(false);
  const [goalPct, setGoalPct] = useState(0);
  const [goalText, setGoalText] = useState("");
  const [rulerProgress, setRulerProgress] = useState(0);

  const [muted, setMuted] = useState<boolean>(sound.muted);
  const [snowing, setSnowing] = useState(false);
  const [showHome, setShowHome] = useState(false);
  const [showSurprise, setShowSurprise] = useState(false);

  const [activeOrnament, setActiveOrnament] = useState<Ornament | null>(null);
  const [jinglePulse, setJinglePulse] = useState(0);
  const [studioOpen, setStudioOpen] = useState(false);
  const [placingOrnament, setPlacingOrnament] = useState<Ornament | null>(null);
  const [shareTarget, setShareTarget] = useState<Ornament | null>(null);

  const [toastMsg, setToastMsg] = useState("");
  const [toastOpen, setToastOpen] = useState(false);

  const oursRef = useRef<Set<number>>(new Set());
  const countRef = useRef(0);
  const shownMetresRef = useRef(0);
  const openIdRef = useRef<number | null>(null);
  const turnRef = useRef(0);
  const seenRef = useRef<number[]>([]);
  const brushedRef = useRef(0);
  const wantedRef = useRef<Set<number>>(new Set());
  const askedRef = useRef<Map<number, number>>(new Map());
  const bandsRef = useRef<Map<number, number>>(new Map());
  const askingTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const placingTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showHomeRef = useRef(false);

  const toast = useCallback((msg: string, ms = 3600) => {
    setToastMsg(msg);
    setToastOpen(true);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastOpen(false), ms);
  }, []);

  const rollHeight = useCallback((to: number) => {
    const from = shownMetresRef.current || to * 0.7;
    const t0 = performance.now();
    shownMetresRef.current = to;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 1200);
      const e = 1 - (1 - k) ** 3;
      const val = from + (to - from) * e;
      setHeightText(`${val.toFixed(to < 100 ? 2 : 1)} m`);
      if (k < 1 && shownMetresRef.current === to) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, []);

  const ingest = useCallback((list: Ornament[], sure = false) => {
    const sc = sceneRef.current;
    if (!sc || !list.length) return;
    const filtered = list
      .filter((o) => sure || !oursRef.current.has(o.id) || !sc.data.get(o.id))
      .map((o) => ({ ...o, art: safeArt(o.art) }));
    if (filtered.length) sc.addData(filtered);
  }, []);

  const updateSurpriseVisibility = useCallback((n: number) => {
    if (n > 4 && (store.get("met") || oursRef.current.size > 0)) {
      setShowSurprise(true);
    }
  }, []);

  const applyCount = useCallback(
    (n: number, born = false, gold = false) => {
      const sc = sceneRef.current;
      if (!sc) return;
      if (n < countRef.current || (n === countRef.current && shownMetresRef.current)) return;

      const before = sc.tree.metres || 0;
      countRef.current = n;
      setCountState(n);
      sc.setCount(n, born, gold);

      const metres = sc.tree.metres;
      rollHeight(metres);
      if (before) popElement(document.getElementById("metres"), 1.6);

      const i = GOALS.findIndex((g) => g.m > metres);
      const goal = GOALS[i];
      if (!goal) {
        setGoalVisible(false);
        setRulerProgress(GOALS.length);
        updateSurpriseVisibility(n);
        return;
      }

      goal.n ??= Tree.countFor(goal.m);
      const base = i ? (GOALS[i - 1].n ??= Tree.countFor(GOALS[i - 1].m)) : 0;
      const left = Math.max(0, goal.n - n);
      const pct = Math.max(0, Math.min(100, Math.round(((n - base) / (goal.n - base)) * 100)));

      setGoalVisible(true);
      setGoalPct(pct);
      setGoalText(
        `${formatNumber(left)} more ornament${left === 1 ? "" : "s"} and it’s the height of ${goal.what}`,
      );
      setRulerProgress(i + (n - base) / (goal.n - base));
      updateSurpriseVisibility(n);

      const crossed =
        before > 0 ? [...GOALS].reverse().find((q) => q.m <= metres && q.m > before) : null;
      if (crossed) {
        toast(`The tree is now the height of ${crossed.what}!`, 6000);
        sound.fanfare();
      }
    },
    [rollHeight, toast, updateSurpriseVisibility],
  );

  const lingerPlacing = useCallback((ms = 14000) => {
    clearTimeout(placingTimerRef.current);
    placingTimerRef.current = setTimeout(() => {
      if (sceneRef.current?.held) {
        lingerPlacing(4000);
      } else {
        setPlacingOrnament(null);
        document.body.classList.remove("placing");
      }
    }, ms);
  }, []);

  const hidePlacing = useCallback(() => {
    clearTimeout(placingTimerRef.current);
    setPlacingOrnament(null);
    document.body.classList.remove("placing");
  }, []);

  const showPlacing = useCallback(
    (o: Ornament) => {
      setPlacingOrnament(o);
      document.body.classList.add("placing");
      lingerPlacing();
    },
    [lingerPlacing],
  );

  const closeCard = useCallback((keepTurn = false) => {
    if (!keepTurn) turnRef.current++;
    openIdRef.current = null;
    setActiveOrnament(null);
    document.body.classList.remove("reading");
    if (!keepTurn) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const loadOrnament = useCallback(
    async (id: number): Promise<Ornament | null> => {
      const sc = sceneRef.current;
      if (!sc) return null;
      if (!sc.data.has(id)) {
        const list = await pickOrnaments([id]);
        ingest(list);
        if (!sc.data.has(id)) sc.data.set(id, null);
      }
      return sc.data.get(id) ?? null;
    },
    [ingest],
  );

  const openOrnament = useCallback(
    async (id: number, secs = 1.5) => {
      const sc = sceneRef.current;
      if (!sc) return;
      const myTurn = ++turnRef.current;
      hidePlacing();
      closeCard(true);
      sound.bell(id, 0, 0.7);
      let loaded: Ornament | null = null;
      try {
        [loaded] = await Promise.all([loadOrnament(id), sc.visit(id, secs)]);
      } catch (err) {
        toast(err instanceof Error ? err.message : "Could not load ornament.");
        return;
      }
      if (myTurn !== turnRef.current) return;
      sc.ring(id);
      if (!loaded) {
        toast("That ornament was taken down.");
        return;
      }
      openIdRef.current = loaded.id;
      setActiveOrnament({ ...loaded });
      document.body.classList.add("reading");
      sound.bell(id);
      store.set("met", 1);
      updateSurpriseVisibility(countRef.current);
      window.history.replaceState(null, "", `?o=${id}`);
    },
    [closeCard, hidePlacing, loadOrnament, toast, updateSurpriseVisibility],
  );

  // Global jelly pop feedback on button clicks
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.("button");
      if (btn && !btn.disabled) popElement(btn);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Initialize Three.js WebGL Scene once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const flushWanted = async () => {
      askingTimerRef.current = undefined;
      const want = [...wantedRef.current].slice(0, 300);
      const now = Date.now();
      want.forEach((id) => {
        wantedRef.current.delete(id);
        askedRef.current.set(id, now);
      });
      try {
        const list = await pickOrnaments(want);
        const back = new Set(list.map((o) => o.id));
        want.forEach((id) => {
          if (!back.has(id) && sceneRef.current && !sceneRef.current.data.has(id)) {
            sceneRef.current.data.set(id, null);
          }
        });
        ingest(list);
      } catch {
        want.forEach((id) => askedRef.current.delete(id));
      }
    };

    const scene = new Scene(canvas, {
      need(ids: number[]) {
        ids.forEach((id) => {
          if (Date.now() - (askedRef.current.get(id) || 0) > 20000) {
            wantedRef.current.add(id);
          }
        });
        if (wantedRef.current.size && !askingTimerRef.current) {
          askingTimerRef.current = setTimeout(
            flushWanted,
            wantedRef.current.size > 12 ? 60 : 1200,
          );
        }
      },
      first: () =>
        [
          openIdRef.current,
          ...oursRef.current,
          ...Array.from({ length: 8 }, (_, i) => countRef.current - i),
        ].filter((id): id is number => typeof id === "number" && id > 0),
      tap: (id: number) => {
        if (id) openOrnament(id);
        else {
          hidePlacing();
          closeCard();
        }
      },
      whirl: (v: number) => sound.whirl(v),
      own: (id: number) => oursRef.current.has(id),
      lifted: (id: number) => {
        closeCard();
        sound.bell(id, 0, 0.6);
        sound.bell(id + 3, 0.06, 0.5);
        navigator.vibrate?.(12);
      },
      brush: (id: number) => {
        const now = performance.now();
        if (now - brushedRef.current > 90) {
          brushedRef.current = now;
          sound.bell(id, 0, 0.14);
        }
      },
      async dropped(id: number, at: [number, number], undo: () => void) {
        if (document.body.classList.contains("placing")) lingerPlacing();
        [4, 2, 0].forEach((n, i) => sound.bell(n, i * 0.05, 0.6));
        navigator.vibrate?.([10, 30, 20]);
        try {
          await moveOrnament(id, at[0], at[1]);
          broadcastChange(id);
        } catch (err) {
          undo();
          toast(err instanceof Error ? err.message : "Could not move ornament.");
        }
      },
      band(from: number, to: number) {
        const k = Math.floor(from / 16);
        for (let i = k; i * 16 < to; i++) {
          if (i < 0 || Date.now() - (bandsRef.current.get(i) || 0) < 90000) continue;
          bandsRef.current.set(i, Date.now());
          getMovedOrnaments(i * 16, i * 16 + 16)
            .then((list) => ingest(list))
            .catch(() => {});
        }
      },
      frame() {
        const h = scene.homeish(showHomeRef.current);
        if (h !== showHomeRef.current) {
          showHomeRef.current = h;
          setShowHome(!h);
          if (h) hidePlacing();
          document.body.classList.toggle("near", !h);
        }
      },
    }) as unknown as TreeSceneInstance;

    sceneRef.current = scene;
    showHomeRef.current = true;

    let cancelled = false;
    (async () => {
      try {
        const n = await getCount();
        if (cancelled) return;
        const recentIds = [n, n - 1, n - 2, n - 3, n - 4, n - 5].filter((i) => i > 0);
        if (recentIds.length) {
          const list = await pickOrnaments(recentIds);
          if (!cancelled) ingest(list);
        }
        applyCount(n);

        const mine = await getMine();
        if (cancelled) return;
        mine.ornaments.forEach((o) => oursRef.current.add(o.id));
        ingest(mine.ornaments, true);
        scene.reselect = true;
        updateSurpriseVisibility(n);

        const urlId = Number(new URLSearchParams(window.location.search).get("o"));
        if (urlId >= 1 && urlId <= n) {
          await wait(2400);
          if (!cancelled) openOrnament(urlId, 2.0);
        }
      } catch (err) {
        setHeightText("very");
        toast(err instanceof Error ? err.message : "Could not reach the tree.", 8000);
      }
    })();

    const unsubscribe = subscribeLive(async (id) => {
      if (!id) return;
      try {
        const list = (await pickOrnaments([id])).filter((o) => !oursRef.current.has(o.id));
        ingest(list);
        const maxId = Math.max(0, ...list.map((o) => o.id));
        if (maxId > countRef.current) {
          applyCount(maxId, true, true);
          const newest = list.find((o) => o.id === maxId);
          if (newest) {
            toast(`${newest.name} just hung a ${shapeKind(newest)}`);
          }
        }
      } catch {
        /* ignore transient live sync error */
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
      clearTimeout(askingTimerRef.current);
      clearTimeout(toastTimerRef.current);
      clearTimeout(placingTimerRef.current);
    };
  }, [
    applyCount,
    closeCard,
    hidePlacing,
    ingest,
    lingerPlacing,
    openOrnament,
    toast,
    updateSurpriseVisibility,
  ]);

  // Escape closes ornament card when studio and share dialog are closed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !studioOpen && !shareTarget && openIdRef.current) {
        closeCard();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeCard, shareTarget, studioOpen]);

  const handleToggleSound = () => {
    const nextMuted = sound.toggle();
    setMuted(nextMuted);
  };

  const handleToggleSnow = () => {
    const sc = sceneRef.current;
    if (!sc) return;
    const next = !sc.snowing;
    sc.snowing = next;
    setSnowing(next);
    document.body.classList.toggle("snowing", next);
    if (next) {
      toast("It’s snowing, just for you");
      [9, 7, 5, 4, 2].forEach((n, i) => sound.bell(n, i * 0.13, 0.35));
    }
  };

  const handleGoHome = () => {
    hidePlacing();
    closeCard();
    sceneRef.current?.home();
  };

  const handleSurprise = () => {
    if (!countRef.current) {
      toast("Nothing to find yet. Hang the first one!");
      return;
    }
    let id = 1;
    let tries = 0;
    do {
      id = 1 + Math.floor(Math.random() * countRef.current);
    } while (
      (seenRef.current.includes(id) || sceneRef.current?.data.get(id) === null) &&
      ++tries < 30
    );
    seenRef.current.push(id);
    if (seenRef.current.length > 40) seenRef.current.shift();
    openOrnament(id, 1.3);
  };

  const handleJingle = async () => {
    const current = activeOrnament;
    const sc = sceneRef.current;
    if (!current || !sc) return;

    setJinglePulse((p) => p + 1);
    sc.ring(current.id);
    popElement(document.getElementById("jingle"));
    if (!current.rung) sc.ripple(current.id);
    [0, 2, 4].forEach((n, i) => sound.bell(current.id + n, i * 0.07));
    navigator.vibrate?.(15);

    if (current.rung) return;
    const optimistic: Ornament = {
      ...current,
      rung: true,
      jingles: current.jingles + 1,
    };
    sc.data.set(current.id, optimistic);
    setActiveOrnament(optimistic);

    try {
      const serverCount = await jingleOrnament(current.id);
      const updated: Ornament = { ...optimistic, jingles: serverCount };
      sc.data.set(current.id, updated);
      if (openIdRef.current === current.id) setActiveOrnament(updated);
    } catch {
      const reverted: Ornament = { ...current, rung: false };
      sc.data.set(current.id, reverted);
      if (openIdRef.current === current.id) setActiveOrnament(reverted);
    }
  };

  const handleReport = async () => {
    if (!activeOrnament) return;
    const ok = window.confirm(
      "Report this ornament as offensive or private? After a few reports it comes down.",
    );
    if (!ok) return;
    try {
      await reportOrnament(activeOrnament.id);
      toast("Thanks. We’ll take a look.");
      closeCard();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not submit report.");
    }
  };

  const handleShareCard = async () => {
    if (!activeOrnament) return;
    const url = `${window.location.origin}${window.location.pathname}?o=${activeOrnament.id}`;
    const isOwn = oursRef.current.has(activeOrnament.id);
    const text = `${isOwn ? "My" : `${activeOrnament.name}’s`} ${shapeKind(activeOrnament)} is on the Treemendous tree. Hang yours:`;
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") {
        window.prompt("Copy this link", url);
      }
    }
  };

  const handleSubmitOrnament = async (payload: {
    name: string;
    message: string;
    art: OrnamentArt;
  }) => {
    const sc = sceneRef.current;
    const created = await hangOrnament(payload);
    created.art = safeArt(created.art);
    broadcastChange(created.id);
    store.set("name", created.name);
    setStudioOpen(false);

    if (sc) {
      sc.data.set(created.id, created);
      oursRef.current.add(created.id);
      if (created.id > countRef.current + 1) applyCount(created.id - 1);
      await sc.visit(created.id > countRef.current ? Math.max(1, countRef.current) : created.id, 1.4);
      applyCount(created.id, true);
      await sc.visit(created.id, 0.6);
      await wait(sc.landing(created.id) * 1000);
      sound.fanfare();
      navigator.vibrate?.([20, 40, 60]);
      window.history.replaceState(null, "", `?o=${created.id}`);
      sc.ripple(created.id);
      launchConfetti();
      await wait(700);
    }

    showPlacing(created);
  };

  const renderPortrait = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      art: OrnamentArt,
      x: number,
      y: number,
      size: number,
    ) => {
      sceneRef.current?.portrait(ctx, art, x, y, size);
    },
    [],
  );

  const studioBridge = useMemo(
    () => ({
      getStudio: () => sceneRef.current?.studio ?? null,
      touch: (x: number, y: number) => sceneRef.current?.touch(x, y) ?? null,
      bounce: (k?: number) => sceneRef.current?.bounce(k),
      portrait: (
        ctx: CanvasRenderingContext2D,
        art: OrnamentArt,
        x: number,
        y: number,
        size: number,
      ) => sceneRef.current?.portrait(ctx, art, x, y, size),
      openStudio: (art: OrnamentArt) => sceneRef.current?.openStudio(art),
      closeStudio: () => sceneRef.current?.closeStudio(),
    }),
    [],
  );

  const posterRenderer = useMemo(() => ({ portrait: renderPortrait }), [renderPortrait]);

  return (
    <>
      <canvas
        ref={canvasRef}
        id="tree"
        tabIndex={0}
        aria-label="The tree. Drag to spin it, scroll or pinch to zoom, tap an ornament to read it. Arrow keys also move the view."
      />

      <Hud
        heightText={heightText}
        goalVisible={goalVisible}
        goalPct={goalPct}
        goalText={goalText}
      />

      <ToolsNav
        muted={muted}
        snowing={snowing}
        showHome={showHome}
        onToggleSound={handleToggleSound}
        onToggleSnow={handleToggleSnow}
        onGoHome={handleGoHome}
      />

      <GrowthRuler visible={count > 0} progress={rulerProgress} />

      <Toast message={toastMsg} visible={toastOpen} />

      <PlacingBanner
        visible={Boolean(placingOrnament)}
        shapeLabel={placingOrnament ? shapeKind(placingOrnament) : "ornament"}
        onShare={() => {
          const target = placingOrnament;
          hidePlacing();
          if (target) setShareTarget(target);
        }}
      />

      <Dock
        count={count}
        showSurprise={showSurprise}
        onHang={() => {
          hidePlacing();
          closeCard();
          setStudioOpen(true);
        }}
        onSurprise={handleSurprise}
      />

      <OrnamentCard
        ornament={activeOrnament}
        isOwn={activeOrnament ? oursRef.current.has(activeOrnament.id) : false}
        jinglePulse={jinglePulse}
        renderPortrait={renderPortrait}
        onClose={() => closeCard()}
        onJingle={handleJingle}
        onShare={handleShareCard}
        onReport={handleReport}
      />

      <StudioOverlay
        open={studioOpen}
        bridge={studioBridge}
        onClose={() => setStudioOpen(false)}
        onToast={toast}
        onSubmitOrnament={handleSubmitOrnament}
      />

      <ShareDialog
        open={Boolean(shareTarget)}
        ornament={shareTarget}
        heightLabel={heightText}
        renderer={posterRenderer}
        onClose={() => setShareTarget(null)}
        onToast={toast}
      />
    </>
  );
}
