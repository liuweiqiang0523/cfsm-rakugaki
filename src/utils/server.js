export const HOURS = ["0.167", "0.5", "1", "6", "12", "24", "48", "96", "168"];
export const PROBES = [
  "ct",
  "cu",
  "cm",
  "bd",
  "node_1",
  "node_2",
  "node_3",
  "node_4",
];
export const online = (row, now = Date.now()) =>
  Number(row?.last_updated) > now - 300_000;
export const numeric = (v) =>
  v !== null &&
  v !== false &&
  v !== "" &&
  v !== undefined &&
  Number.isFinite(Number(v))
    ? Number(v)
    : undefined;
export const percent = (used, total) =>
  numeric(used) !== undefined && total > 0
    ? (100 * Number(used)) / Number(total)
    : undefined;
export const probeName = (key, config) =>
  config[key.startsWith("node_") ? `${key}_name` : `custom_${key}_name`] ||
  ({ ct: "CT", cu: "CU", cm: "CM", bd: "BGP" }[key] ?? `Node ${key.at(-1)}`);
export const serverKey = (siteIndex, id) => `${siteIndex}:${id}`;
export function formatBytes(v, suffix = "") {
  let n = numeric(v);
  if (n === undefined || n < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i ? (n >= 100 ? 0 : n >= 10 ? 1 : 2) : 0)} ${units[i]}${suffix}`;
}
export const formatMB = (v) =>
  numeric(v) === undefined ? "—" : formatBytes(Number(v) * 1048576);
export const probeText = (v, suffix, timeout) =>
  v === null
    ? timeout
    : numeric(v) === undefined
      ? "—"
      : `${Number(v).toFixed(suffix === "%" ? 1 : 0)}${suffix}`;
export function uptime(v) {
  let ms = numeric(v);
  if (!ms) return "—";
  if (ms < 1e11) ms *= 1000;
  const h = Math.max(0, Math.floor((Date.now() - ms) / 3_600_000));
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}
export function gpuList(value) {
  try {
    const list = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(list)
      ? list.filter((item) => item && typeof item === "object")
      : [];
  } catch {
    return [];
  }
}
export function traffic(row) {
  const rx = numeric(row.net_rx_monthly),
    tx = numeric(row.net_tx_monthly);
  const mode = row.traffic_calc_type;
  const used =
    mode === "dl"
      ? rx
      : mode === "ul"
        ? tx
        : rx === undefined || tx === undefined
          ? undefined
          : mode === "max"
            ? Math.max(rx, tx)
            : rx + tx;
  return {
    used,
    quota: numeric(row.traffic_limit)
      ? Number(row.traffic_limit) * 1073741824
      : undefined,
  };
}
export function flagCode(region) {
  return /^[A-Za-z]{2}$/.test(region || "") ? region.toLowerCase() : "";
}
const osIcons = [
  [/macos|darwin/i, "macos.svg"],
  [/ubuntu/i, "ubuntu.svg"],
  [/debian/i, "debian.svg"],
  [/windows/i, "windows.svg"],
  [/alpine/i, "alpine.webp"],
  [/arch linux/i, "arch.svg"],
  [/centos/i, "centos.svg"],
  [/fedora/i, "fedora.svg"],
  [/rocky/i, "rocky.svg"],
  [/openwrt/i, "openwrt.svg"],
];
export function osIcon(name) {
  const hit = osIcons.find(([pattern]) => pattern.test(name || ""));
  return hit ? `os-${hit[1]}` : "";
}

const LIVE_FIELDS = new Set(
  "cpu ram_total ram_used swap_total swap_used disk_total disk_used disk gpu_info load_avg net_in_speed net_out_speed net_tx net_rx net_tx_monthly net_rx_monthly tcp_conn udp_conn processes boot_time interface cpu_info cpu_cores os arch kernel_version ip_v4 ip_v6"
    .split(" ")
    .concat(PROBES.flatMap((k) => [`ping_${k}`, `loss_${k}`])),
);
const blockedKeys = new Set(["__proto__", "constructor", "prototype"]);
export function mergeUpdate(previous, samples) {
  let newest = Number(previous?.last_updated) || 0;
  const merged = { ...previous };
  for (const point of [...samples].sort(
    (a, b) => (a.ts ?? a.timestamp ?? 0) - (b.ts ?? b.timestamp ?? 0),
  )) {
    const data = point.data || point.payload || point.metrics;
    const ts = Number(point.ts ?? point.timestamp ?? data?.timestamp);
    if (
      !data ||
      typeof data !== "object" ||
      !Number.isFinite(ts) ||
      ts < newest
    )
      continue;
    newest = ts;
    for (const [key, value] of Object.entries(data)) {
      if (!LIVE_FIELDS.has(key) || value === undefined) continue;
      if (key === "disk" && value && typeof value === "object") {
        merged.disk = Object.fromEntries(
          [
            ...Object.entries(merged.disk || {}),
            ...Object.entries(value),
          ].filter(([k]) => !blockedKeys.has(k)),
        );
      } else merged[key] = value;
    }
  }
  if (newest) merged.last_updated = newest;
  return merged;
}
export const probeValue = (value) => (value === "false" ? false : value);
export function homeProbeRows(row, sys, config) {
  if (sys.show_three_net_details !== true) return [];
  const ping = Array.isArray(row.ping) ? row.ping : [],
    loss = Array.isArray(row.loss) ? row.loss : [];
  if (!ping.length && !loss.length) return [];
  return PROBES.map((key) => {
    const p = probeValue(
      Object.hasOwn(row, `ping_${key}`)
        ? row[`ping_${key}`]
        : ping.at(-1)?.[key],
    );
    const l = probeValue(
      Object.hasOwn(row, `loss_${key}`)
        ? row[`loss_${key}`]
        : loss.at(-1)?.[key],
    );
    return {
      key,
      label: probeName(key, { ...config, ...sys }),
      ping: p,
      loss: l,
      values: ping.map((v) => probeValue(v?.[key])),
      losses: loss.map((v) => probeValue(v?.[key])),
    };
  })
    .filter((row) =>
      [row.ping, row.loss, ...row.values, ...row.losses].some(
        (v) => v !== undefined && v !== false,
      ),
    )
    .slice(0, 3);
}
