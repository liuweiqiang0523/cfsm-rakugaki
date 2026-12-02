import { mergeUpdate } from "./server.js";

export function liveScope({
  site,
  scope,
  ids,
  onFlush,
  onState,
  onTimeout,
  Socket = WebSocket,
}) {
  if (!ids.length) return () => {};
  const allowed = new Set(ids);
  const pending = new Map();
  let socket,
    retryTimer,
    connectTimer,
    flushTimer,
    deadlineTimer,
    stopped = false,
    retries = 0;
  const clear = () => {
    for (const timer of [retryTimer, connectTimer, flushTimer, deadlineTimer])
      clearTimeout(timer);
    pending.clear();
  };
  const stop = () => {
    stopped = true;
    clear();
    const active = socket;
    socket = null;
    if (active?.readyState < 2) active.close();
  };
  const reconnect = () => {
    if (stopped || document.hidden) return;
    if (retries >= 5) return onState("offline");
    onState("retrying");
    retryTimer = setTimeout(connect, Math.min(30_000, 1500 * 2 ** retries++));
  };
  function connect() {
    if (stopped || document.hidden) return;
    let current;
    try {
      socket = current = new Socket(site.socketUrl(scope));
    } catch {
      reconnect();
      return;
    }
    onState("connecting");
    connectTimer = setTimeout(() => {
      if (current === socket) current.close();
    }, 15_000);
    current.onopen = () => {
      if (stopped || current !== socket) return;
      clearTimeout(connectTimer);
      current.send(JSON.stringify({ type: "subscribe", scope, ids }));
      const minutes = Number(site.config.frontend_ws_timeout_minutes);
      if (minutes > 0 && !deadlineTimer)
        deadlineTimer = setTimeout(
          () => {
            stop();
            onTimeout();
          },
          Math.min(minutes * 60_000, 2_147_483_647),
        );
    };
    current.onmessage = ({ data }) => {
      if (stopped || current !== socket) return;
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (msg?.type === "subscribed") onState("live");
      if (msg?.type !== "batchUpdate" || !Array.isArray(msg.updates)) return;
      retries = 0;
      for (const update of msg.updates) {
        if (
          !allowed.has(String(update?.serverId)) ||
          !Array.isArray(update.samples)
        )
          continue;
        const id = String(update.serverId);
        pending.set(
          id,
          mergeUpdate(
            pending.get(id),
            update.samples.filter(Boolean).map((p) => ({
              ...p,
              ts:
                p.ts ??
                p.timestamp ??
                (p.data || p.payload || p.metrics)?.last_updated ??
                msg.ts,
            })),
          ),
        );
      }
      if (pending.size && !flushTimer)
        flushTimer = setTimeout(() => {
          flushTimer = null;
          if (stopped || document.hidden) {
            pending.clear();
            return;
          }
          onFlush(new Map(pending));
          pending.clear();
        }, 1000);
    };
    current.onclose = () => {
      if (stopped || current !== socket) return;
      clearTimeout(connectTimer);
      socket = null;
      reconnect();
    };
    current.onerror = () => {
      if (current === socket && current.readyState < 2) current.close();
    };
  }
  connect();
  return stop;
}

export function applyLive(row, patch) {
  if (!patch?.last_updated || Number(row.last_updated) > patch.last_updated)
    return row;
  return mergeUpdate(row, [{ ts: patch.last_updated, data: patch }]);
}
