import { test } from "node:test";
import assert from "node:assert/strict";
import { createSite } from "../src/utils/api.js";
import {
  homeProbeRows,
  mergeUpdate,
  probeText,
  traffic,
} from "../src/utils/server.js";
import { applyLive, liveScope } from "../src/utils/live.js";
const store = () => {
  const values = new Map();
  return {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
};
const origin = "https://example.invalid";
const endpoint = (url) => new URL(url).pathname;

test("API uses one startup config and reuses Turnstile proof across reloads", async () => {
  const storage = store(),
    log = [];
  const fetcher = async (url, { headers }) => {
    log.push([endpoint(url), headers]);
    if (endpoint(url) === "/api/config")
      return Response.json(
        headers["X-Turnstile-Token"]
          ? { verified: true, turnstile_verified: "cached-proof" }
          : {
              is_public: true,
              turnstile_enabled: true,
              turnstile_site_key: "test",
            },
      );
    if (headers["X-Turnstile-Verified"] !== "cached-proof")
      return new Response(null, { status: 403 });
    return Response.json({ servers: [] });
  };
  const make = () =>
    createSite(origin, { storage, fetcher, currentOrigin: origin });
  let presented = 0;
  const present = async () => {
    presented++;
    return "test-callback";
  };
  const client = make();
  await Promise.all([client.init(), client.init()]);
  await Promise.all([
    client.read("/api/servers", { present }),
    client.read("/api/server", { present }),
  ]);
  assert.equal(presented, 1);
  assert.equal(
    log.filter(([path, h]) => path === "/api/config" && !h["X-Turnstile-Token"])
      .length,
    1,
  );
  const reloaded = make();
  await reloaded.init();
  await reloaded.read("/api/servers", { present });
  assert.equal(presented, 1);
  storage.setItem("turnstile_verified", "expired");
  await Promise.all([
    reloaded.read("/api/server", { present }),
    reloaded.read("/api/history/all", { present }),
  ]);
  assert.equal(presented, 2);
});

test("private anonymous redirects once, while JWT is only put in cross-origin WS URL", async () => {
  const storage = store();
  storage.setItem("jwt_token", "test-jwt");
  storage.setItem("turnstile_verified", "unused");
  let redirects = 0;
  const fetcher = async (url, { headers }) => {
    assert.equal(headers.Authorization, "Bearer test-jwt");
    assert.equal(headers["X-Turnstile-Verified"], undefined);
    return Response.json({ is_public: false, authorization: false });
  };
  const site = createSite(origin, {
    storage,
    fetcher,
    currentOrigin: origin,
    login: () => redirects++,
  });
  assert.equal(site.socketUrl("all").searchParams.has("token"), false);
  const remote = createSite(origin, {
    storage,
    fetcher,
    currentOrigin: "https://pages.example.invalid",
  });
  assert.equal(
    remote.socketUrl("test-id").searchParams.get("token"),
    "test-jwt",
  );
  for (let i = 0; i < 2; i++)
    await assert.rejects(site.init(), { status: 401 });
  assert.equal(redirects, 1);
  assert.equal(storage.getItem("jwt_token"), null);
});

test("delta merge preserves report fields and probe false/null/zero semantics", () => {
  const row = {
    id: "a",
    last_updated: 10,
    disk_used: 20,
    ping_ct: 5,
    loss_ct: 7,
    gpu_info: [{ id: 0, name: "test", info: 17 }],
  };
  const patch = mergeUpdate(undefined, [
    { ts: 11, payload: { ping_ct: null, loss_ct: 0, disk: { read_bps: 10 } } },
    {
      ts: 12,
      data: { cpu: 45, disk: { write_bps: 20 }, server_group: "not-accepted" },
    },
  ]);
  const result = applyLive(row, patch);
  assert.equal(result.last_updated, 12);
  assert.equal(result.cpu, 45);
  assert.equal(result.disk_used, 20);
  assert.equal(result.ping_ct, null);
  assert.equal(result.loss_ct, 0);
  assert.deepEqual(result.gpu_info, row.gpu_info);
  assert.deepEqual(result.disk, { read_bps: 10, write_bps: 20 });
  assert.equal(result.server_group, undefined);
  assert.equal(probeText(0, "%", "Timeout"), "0.0%");
  assert.equal(probeText(null, " ms", "Timeout"), "Timeout");
  const windows = {
    ping: [{ ct: null, cu: "false" }],
    loss: [{ ct: 0, cu: false }],
  };
  assert.deepEqual(homeProbeRows(windows, {}, {}), []);
  const rows = homeProbeRows(
    windows,
    { show_three_net_details: true },
    { custom_ct_name: "Carrier" },
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, "Carrier");
  assert.equal(rows[0].ping, null);
  assert.equal(rows[0].loss, 0);
  assert.equal(
    traffic({
      traffic_calc_type: "dl",
      net_rx_monthly: 1024,
      net_tx_monthly: 2048,
      traffic_limit: "1",
    }).used,
    1024,
  );
});

test("only subscribed server IDs are flushed in one batch per second", async () => {
  globalThis.document = { hidden: false };
  class Socket {
    constructor() {
      globalThis.testSocket = this;
      this.readyState = 1;
    }
    send(value) {
      this.sent = JSON.parse(value);
    }
    close() {
      this.readyState = 3;
    }
  }
  const states = [],
    flushed = [];
  const stop = liveScope({
    site: { socketUrl: () => new URL("ws://localhost"), config: {} },
    scope: "all",
    ids: ["a"],
    Socket,
    onState: (s) => states.push(s),
    onFlush: (patch) => flushed.push(patch),
  });
  try {
    const s = globalThis.testSocket;
    s.onopen();
    assert.deepEqual(s.sent, { type: "subscribe", scope: "all", ids: ["a"] });
    s.onmessage({ data: JSON.stringify({ type: "subscribed" }) });
    for (let i = 1; i < 4; i++)
      s.onmessage({
        data: JSON.stringify({
          type: "batchUpdate",
          updates: [
            {
              serverId: "a",
              samples: [
                { ts: i, data: i === 1 ? { disk_total: 42 } : { cpu: i } },
              ],
            },
            { serverId: "b", samples: [{ ts: i, data: { cpu: 100 } }] },
          ],
        }),
      });
    assert.equal(flushed.length, 0);
    await new Promise((r) => setTimeout(r, 1050));
    assert.equal(flushed.length, 1);
    assert.deepEqual(
      [...flushed[0]],
      [["a", { disk_total: 42, last_updated: 3, cpu: 3 }]],
    );
    assert.deepEqual(states, ["connecting", "live"]);
  } finally {
    stop();
    delete globalThis.document;
    delete globalThis.testSocket;
  }
});
