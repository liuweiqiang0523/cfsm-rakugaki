import {
  shallowReactive,
  shallowRef,
  reactive,
  ref,
  watch,
  onMounted,
  onUnmounted,
} from "vue";
import { apiOrigins, createSite, presentTurnstile } from "../utils/api.js";
import { applyLive, liveScope } from "../utils/live.js";
import { HOURS, serverKey } from "../utils/server.js";
export const MONITOR = Symbol("monitor");
export function useMonitor(route) {
  const sites = apiOrigins().map((origin) => createSite(origin));
  // createSite closes over its raw object. Encapsulate those mutations by
  // keeping its published state in a separate reactive record per backend.
  const records = sites.map((site) =>
    shallowReactive({
      api: site,
      config: null,
      nodes: [],
      stats: {},
      sys: {},
      loaded: false,
    }),
  );
  const active = reactive({
    row: null,
    history: [],
    hours: HOURS[0],
    historyBusy: false,
    historyError: null,
    busy: true,
    error: null,
  });
  const challenges = shallowRef([]),
    paused = ref(false),
    status = reactive({});
  let controller,
    historyController,
    stops = [],
    generation = 0,
    initialized,
    resumeSnapshot = false;
  const present = (origin, key) =>
    presentTurnstile(origin, key, (challenge) => {
      const finish = (cb) => (value) => {
        challenges.value = challenges.value.filter((c) => c.origin !== origin);
        cb(value);
      };
      challenges.value = [
        ...challenges.value,
        {
          ...challenge,
          resolve: finish(challenge.resolve),
          reject: finish(challenge.reject),
        },
      ];
    });
  const init = () =>
    (initialized ??= Promise.allSettled(
      records.map(async (record) => {
        record.config = await record.api.init();
      }),
    ));
  const target = () => {
    if (!route.params.id) return null;
    const i = route.query.site === undefined ? 0 : Number(route.query.site);
    return { id: String(route.params.id), index: i, record: records[i] };
  };
  const read = (record, path, signal) =>
    record.api.read(path, { signal, present });
  function stopStreams() {
    stops.forEach((stop) => stop());
    stops = [];
    Object.keys(status).forEach((key) => delete status[key]);
  }
  function cancelRequests({ history = true } = {}) {
    controller?.abort();
    if (history) historyController?.abort();
    generation++;
    stopStreams();
  }
  function streams(detail) {
    stopStreams();
    if (paused.value || document.hidden) return;
    const bind = (record, i, scope, ids, flush) => {
      if (!record?.config || !ids.length) return;
      stops.push(
        liveScope({
          site: record.api,
          scope,
          ids,
          onFlush: flush,
          onState: (value) => {
            status[i] = value;
          },
          onTimeout: () => {
            paused.value = true;
            stopStreams();
          },
        }),
      );
    };
    if (detail) {
      if (active.row)
        bind(detail.record, detail.index, detail.id, [detail.id], (patch) => {
          const live = patch.get(detail.id);
          if (live) active.row = applyLive(active.row, live);
        });
    } else
      records.forEach((record, i) => {
        bind(
          record,
          i,
          "all",
          record.nodes.map((n) => String(n.id)),
          (patch) => {
            record.nodes = record.nodes.map((n) =>
              patch.has(String(n.id))
                ? applyLive(n, patch.get(String(n.id)))
                : n,
            );
          },
        );
      });
  }
  async function loadHistory(hours = active.hours) {
    const detail = target();
    if (!detail?.record?.config || !HOURS.includes(hours)) return;
    historyController?.abort();
    const signal = (historyController = new AbortController()).signal;
    active.hours = hours;
    active.historyBusy = true;
    active.historyError = null;
    active.history = [];
    try {
      const value = await read(
        detail.record,
        `/api/history/all?id=${encodeURIComponent(detail.id)}&hours=${hours}`,
        signal,
      );
      if (!signal.aborted) active.history = Array.isArray(value) ? value : [];
    } catch (e) {
      if (!signal.aborted) active.historyError = e;
    } finally {
      if (!signal.aborted) active.historyBusy = false;
    }
  }
  async function refresh({ returning = false, reset = false } = {}) {
    cancelRequests({ history: !returning });
    const rev = generation;
    const signal = (controller = new AbortController()).signal;
    const detail = target();
    if (reset) {
      active.row = null;
      active.history = [];
      active.hours = HOURS[0];
      active.historyError = null;
      active.historyBusy = false;
    }
    active.error = null;
    active.busy = true;
    try {
      const initialized = await init();
      if (signal.aborted) return;
      if (detail) {
        if (!detail.record?.config)
          throw (
            initialized[detail.index]?.reason || new Error("Unknown API site")
          );
        const row = await read(
          detail.record,
          `/api/server?id=${encodeURIComponent(detail.id)}`,
          signal,
        );
        if (signal.aborted) return;
        active.row = row;
        if (!returning) void loadHistory();
      } else {
        // Visiting the list for a second time uses the cached snapshot. A tab
        // becoming visible is the sole automatic foreground REST refresh.
        const results = await Promise.allSettled(
          records.map(async (record, i) => {
            if (!record.config) throw initialized[i].reason;
            if (!returning && record.loaded) return;
            const result = await read(record, "/api/servers", signal);
            if (signal.aborted) return;
            record.nodes = Array.isArray(result.servers) ? result.servers : [];
            record.stats = result.stats || {};
            record.sys = result.sysConfig || {};
            record.loaded = true;
          }),
        );
        const firstError = results.find((r) => r.status === "rejected");
        if (firstError) active.error = firstError.reason;
      }
      if (!signal.aborted) streams(detail);
    } catch (e) {
      if (!signal.aborted) active.error = e;
    } finally {
      if (rev === generation) active.busy = false;
    }
  }
  function visibility() {
    if (document.hidden) {
      resumeSnapshot = true;
      stopStreams();
    } else if (resumeSnapshot) {
      resumeSnapshot = false;
      // A snapshot already in flight will establish its connection on success.
      if (active.busy) return;
      void refresh({ returning: true });
    }
  }
  function resume() {
    paused.value = false;
    streams(target());
  }
  watch(
    () => [route.params.id, route.query.site],
    () => {
      void refresh({ reset: true });
    },
  );
  onMounted(() => {
    document.addEventListener("visibilitychange", visibility);
    void refresh({ reset: true });
  });
  onUnmounted(() => {
    cancelRequests();
    document.removeEventListener("visibilitychange", visibility);
    for (const c of challenges.value) c.reject(new Error("Page closed"));
  });
  const entries = () =>
    records.flatMap((record, i) =>
      record.nodes.map((node) => ({
        node,
        record,
        i,
        key: serverKey(i, node.id),
      })),
    );
  return {
    records,
    active,
    status,
    paused,
    challenges,
    resume,
    reconnect: () => streams(target()),
    loadHistory,
    entries,
    target,
  };
}
