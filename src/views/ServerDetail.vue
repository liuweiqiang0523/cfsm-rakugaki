<script setup>
import { computed, inject } from "vue";
import { ArrowLeft, ArrowDown, ArrowUp, Timer, Cpu } from "lucide-vue-next";
import { MONITOR } from "../composables/useMonitor.js";
import {
  flagCode,
  osIcon,
  formatBytes,
  formatMB,
  gpuList,
  online,
  percent,
  probeName,
  probeText,
  probeValue,
  numeric,
  uptime,
  HOURS,
  PROBES,
} from "../utils/server.js";
import Meter from "../components/Meter.vue";
import HistoryPlot from "../components/HistoryPlot.vue";
const { t, active, target, loadHistory } = inject(MONITOR);
const row = computed(() => active.row),
  site = computed(() => target()?.record);
const flag = computed(() => flagCode(row.value?.region)),
  os = computed(() => osIcon(row.value?.os));
const colors = [
  "var(--plot-1)",
  "var(--plot-2)",
  "var(--plot-3)",
  "var(--plot-4)",
  "var(--plot-5)",
  "var(--plot-6)",
  "var(--plot-7)",
  "var(--plot-8)",
];
const line = (key, label, color, get = (r) => r[key]) => ({
  key,
  label,
  color: colors[color],
  get,
});
const usage = computed(() => [
  line("cpu", "CPU", 0),
  line("ram", t.value.memory, 1, (r) => percent(r.ram_used, r.ram_total)),
  line("disk", t.value.disk, 2, (r) => percent(r.disk_used, r.disk_total)),
  line("swap", t.value.swap, 3, (r) => percent(r.swap_used, r.swap_total)),
]);
const network = computed(() => [
  line("net_in_speed", t.value.download, 1),
  line("net_out_speed", t.value.upload, 2),
]);
const probes = computed(() =>
  PROBES.map((key, i) => ({
    key,
    ping: probeValue(row.value?.[`ping_${key}`]),
    loss: probeValue(row.value?.[`loss_${key}`]),
    label: probeName(key, site.value?.config || {}),
    i,
  })),
);
const probeLines = (kind) =>
  probes.value.map(({ key, label, i }) => {
    const field = `${kind}_${key}`;
    return line(field, label, i, (r) => probeValue(r[field]));
  });
const currentProbes = computed(() =>
  probes.value.filter(({ ping, loss }) =>
    [ping, loss].some((v) => v !== false && v !== undefined),
  ),
);
const gpu = computed(() => gpuList(row.value?.gpu_info));
const gpuHistory = computed(() =>
  active.history.map((r) => ({ ...r, gpu_info: gpuList(r.gpu_info) })),
);
const gpus = computed(() =>
  [
    ...new Map(
      gpuHistory.value.flatMap((r) =>
        r.gpu_info.map((g, i) => [String(g.id ?? i), g.name || `GPU ${i + 1}`]),
      ),
    ).entries(),
  ].map(([id, name], i) =>
    line(id, name, i % colors.length, (r) => {
      const g = r.gpu_info.find((g, j) => String(g.id ?? j) === id);
      return numeric(
        numeric(g?.info) ??
          g?.info?.utilization ??
          g?.info?.gpu_util ??
          g?.info?.gpu_percent ??
          g?.info?.usage,
      );
    }),
  ),
);
const parseDisk = (d) => {
  if (d && typeof d === "object") return d;
  try {
    return typeof d === "string" ? JSON.parse(d) : null;
  } catch {
    return null;
  }
};
const diskKeys = computed(() =>
  [
    ...new Set(
      active.history.flatMap((r) => Object.keys(parseDisk(r.disk) || {})),
    ),
  ]
    .filter(
      (k) =>
        /read|write/i.test(k) &&
        active.history.some(
          (r) => numeric(parseDisk(r.disk)?.[k]) !== undefined,
        ),
    )
    .slice(0, 8),
);
const disk = computed(() =>
  diskKeys.value.map((k, i) => line(k, k, i, (r) => parseDisk(r.disk)?.[k])),
);
const spans = ["10m", "30m", "1h", "6h", "12h", "24h", "48h", "96h", "7d"];
</script>
<template>
  <RouterLink class="chip detail-back" to="/"
    ><ArrowLeft :size="16" /> {{ t.back }}</RouterLink
  >
  <div v-if="active.busy && !row" class="paper empty" role="status">
    {{ t.loading }}…
  </div>
  <template v-if="row && site">
    <section class="paper detail-hero">
      <div class="detail-heading">
        <span v-if="flag" class="flag"
          ><img :src="`${site.api.origin}/flags/${flag}.svg`" alt=""
        /></span>
        <div>
          <div class="detail-kicker">
            <i class="dot" :class="{ off: !online(row) }" />{{
              online(row) ? t.online : t.offline
            }}
            <span v-if="row.region">· {{ row.region }}</span>
          </div>
          <h1>{{ row.name }}</h1>
        </div>
      </div>
      <div class="detail-meta">
        <span v-if="row.os"
          ><img v-if="os" :src="`${site.api.origin}/os-icons/${os}`" alt="" />{{
            row.os
          }}
          {{ row.arch }}</span
        ><span v-if="row.cpu_info"><Cpu :size="15" />{{ row.cpu_info }}</span
        ><span
          ><Timer :size="15" />{{ t.uptime }} {{ uptime(row.boot_time) }}</span
        ><span v-if="row.ip_v4 === '1'">IPv4</span
        ><span v-if="row.ip_v6 === '1'">IPv6</span>
      </div>
      <div class="meters detail-meters">
        <Meter label="CPU" :value="numeric(row.cpu)" /><Meter
          :label="t.memory"
          :value="percent(row.ram_used, row.ram_total)"
          :caption="`${formatMB(row.ram_used)} / ${formatMB(row.ram_total)}`"
        /><Meter
          :label="t.disk"
          :value="percent(row.disk_used, row.disk_total)"
          :caption="`${formatMB(row.disk_used)} / ${formatMB(row.disk_total)}`"
        /><Meter
          :label="t.swap"
          :value="percent(row.swap_used, row.swap_total)"
          :caption="`${formatMB(row.swap_used)} / ${formatMB(row.swap_total)}`"
        />
      </div>
      <div class="network-line">
        <span
          ><ArrowDown :size="14" />{{
            formatBytes(row.net_in_speed, "/s")
          }}</span
        ><span
          ><ArrowUp :size="14" />{{
            formatBytes(row.net_out_speed, "/s")
          }}</span
        ><small
          >↓ {{ formatBytes(row.net_rx) }} ↑
          {{ formatBytes(row.net_tx) }}</small
        >
      </div>
      <div v-if="currentProbes.length" class="detail-probes">
        <span v-for="p in currentProbes" :key="p.key"
          >{{ p.label }}
          <b v-if="p.ping !== false && p.ping !== undefined">{{
            probeText(p.ping, " ms", t.timeout)
          }}</b><small v-if="p.loss !== false && p.loss !== undefined">{{
            probeText(p.loss, "%", t.timeout)
          }}</small></span
        >
      </div>
      <div v-if="gpu.length" class="detail-meta gpu">
        <span v-for="(g, i) in gpu" :key="g.id ?? i"
          >{{ t.gpu }} · {{ g.name }}</span
        >
      </div>
    </section>
    <section class="history">
      <header class="history-head">
        <h2>{{ t.history }}</h2>
        <div class="ranges" :aria-label="t.history">
          <button
            type="button"
            v-for="(hours, i) in HOURS"
            :key="hours"
            class="chip"
            :aria-pressed="active.hours === hours"
            @click="active.hours !== hours && loadHistory(hours)"
          >
            {{ spans[i] }}
          </button>
        </div>
      </header>
      <div v-if="active.historyBusy" class="paper empty" role="status">
        {{ t.loading }}…
      </div>
      <div
        v-else-if="active.historyError"
        class="paper banner error"
        role="alert"
      >
        {{ t.failure }} · {{ active.historyError.message }}
      </div>
      <div v-else-if="!active.history.length" class="paper empty">
        {{ t.noHistory }}
      </div>
      <div v-else class="plots">
        <HistoryPlot
          :rows="active.history"
          :lines="usage"
          :title="t.usage"
          :empty="t.noHistory"
          :timeout="t.timeout"
          unit="%"
        />
        <HistoryPlot
          :rows="active.history"
          :lines="network"
          :title="t.network"
          :empty="t.noHistory"
          :timeout="t.timeout"
          unit=" B/s"
        />
        <HistoryPlot
          :rows="active.history"
          :lines="probeLines('ping')"
          :title="t.latency"
          :empty="t.noHistory"
          :timeout="t.timeout"
          unit=" ms"
        />
        <HistoryPlot
          :rows="active.history"
          :lines="probeLines('loss')"
          :title="t.loss"
          :empty="t.noHistory"
          :timeout="t.timeout"
          unit="%"
        />
        <HistoryPlot
          v-if="disk.length"
          :rows="active.history"
          :lines="disk"
          :title="t.diskIO"
          :empty="t.noHistory"
          :timeout="t.timeout"
        />
        <HistoryPlot
          v-if="gpus.length"
          :rows="gpuHistory"
          :lines="gpus"
          :title="t.gpu"
          :empty="t.noHistory"
          :timeout="t.timeout"
          unit="%"
        />
      </div>
    </section>
  </template>
</template>
