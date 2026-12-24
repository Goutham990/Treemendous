import { isRemoteBackend, SUPABASE_KEY, SUPABASE_URL } from "./treeApi";

type Listener = (id?: number) => void;

const CHANNEL_NAME = "treemendous:live";
let bc: BroadcastChannel | null = null;
let ws: WebSocket | null = null;
let joined = false;
let beat: ReturnType<typeof setInterval> | undefined;
let again: ReturnType<typeof setTimeout> | undefined;
let tries = 0;
let ref = 1;
let heard: Listener | undefined;

export const isLiveConnected = (): boolean => joined || bc !== null;

function sendWs(payload: Record<string, unknown>): void {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ ref: String(++ref), ...payload }));
  }
}

export function broadcastChange(id: number): void {
  if (!Number.isInteger(id) || id <= 0) return;
  if (bc) {
    try {
      bc.postMessage({ id });
    } catch {
      /* ignore */
    }
  }
  if (joined) {
    sendWs({
      topic: "realtime:tree",
      event: "broadcast",
      payload: { type: "broadcast", event: "changed", payload: { id } },
    });
  }
}

function openRemote(): void {
  if (!isRemoteBackend || !heard || ws || document.hidden) return;
  const topic = "realtime:tree";
  const url = `${SUPABASE_URL.replace(/^http/, "ws")}/realtime/v1/websocket?vsn=1.0.0&apikey=${SUPABASE_KEY}`;
  const socket = new WebSocket(url);
  ws = socket;

  socket.onopen = () => {
    sendWs({
      topic,
      event: "phx_join",
      payload: {
        config: {
          broadcast: { self: false, ack: false },
          presence: { enabled: false },
          private: false,
        },
      },
      ref: "1",
    });
    beat = setInterval(
      () => sendWs({ topic: "phoenix", event: "heartbeat", payload: {} }),
      25000,
    );
  };

  socket.onmessage = (event) => {
    let data;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (data.topic === topic && data.event === "phx_reply" && data.ref === "1") {
      if (data.payload?.status === "ok") {
        joined = true;
        tries = 0;
        heard?.();
      } else {
        socket.close();
      }
    }
    const id =
      data.event === "broadcast" &&
      data.payload?.event === "changed" &&
      data.payload.payload?.id;
    if (Number.isInteger(id) && id > 0) heard?.(id);
  };

  socket.onclose = () => {
    if (ws !== socket) return;
    ws = null;
    joined = false;
    clearInterval(beat);
    clearTimeout(again);
    again = setTimeout(
      openRemote,
      Math.min(300, 5 * 2 ** tries++) * 1000 * (0.7 + Math.random() * 0.6),
    );
  };
}

export function subscribeLive(callback: Listener): () => void {
  heard = callback;
  if (typeof BroadcastChannel !== "undefined" && !bc) {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (e) => {
      const id = e.data?.id;
      if (Number.isInteger(id) && id > 0) heard?.(id);
    };
  }
  if (isRemoteBackend) openRemote();

  const onVisibility = () => {
    if (document.hidden) {
      const s = ws;
      ws = null;
      joined = false;
      clearInterval(beat);
      clearTimeout(again);
      s?.close();
    } else if (isRemoteBackend) {
      tries = 0;
      openRemote();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    document.removeEventListener("visibilitychange", onVisibility);
    clearInterval(beat);
    clearTimeout(again);
    ws?.close();
    ws = null;
    bc?.close();
    bc = null;
    joined = false;
    heard = undefined;
  };
}
