<script setup>
import { computed, inject } from "vue";
import { ArrowDown, ArrowUp, ArrowUpRight } from "lucide-vue-next";
import { MONITOR } from "../composables/useMonitor.js";
import {
  flagCode,
  osIcon,
  formatBytes,
  formatMB,
  homeProbeRows,
  online,
  percent,
  numeric,
  probeText,
  traffic,
  uptime,
} from "../utils/server.js";
import Meter from "./Meter.vue";
import Spark from "./Spark.vue";
const props = defineProps({ entry: Object, mode: String });
const { t } = inject(MONITOR);
const row = computed(() => props.entry.node),
  record = computed(() => props.entry.record);
const flag = computed(() => flagCode(row.value.region)),
  os = computed(() => osIcon(row.value.os));
const tf = computed(() => traffic(row.value));
const ram = computed(() => percent(row.value.ram_used, row.value.ram_total)),
  disk = computed(() => percent(row.value.disk_used, row.value.disk_total));
const probes = computed(() =>
  ["latencyCard", "detailed", "wide"].includes(props.mode)
    ? homeProbeRows(row.value, record.value.sys, record.value.config)
    : [],
);
const route = computed(() => ({
  path: `/server/${encodeURIComponent(row.value.id)}`,
  query: props.entry.i ? { site: props.entry.i } : {},
}));
const showPrice = computed(
  () =>
    record.value.sys.show_price &&
    row.value.price !== null &&
    row.value.price !== undefined &&
    row.value.price !== "",
);
</script>
<template>
  <article class="paper node" :class="`node-${mode}`">
    <header class="node-head">
      <span v-if="flag" class="flag"
        ><img
          :src="`${record.api.origin}/flags/${flag}.svg`"
          alt=""
          loading="lazy"
          @error="$event.currentTarget.hidden = true"
      /></span>
      <RouterLink :to="route" class="node-title">{{ row.name }}</RouterLink>
      <span
        class="node-state"
        :title="online(row) ? t.online : t.offline"
        :aria-label="online(row) ? t.online : t.offline"
        ><i class="dot" :class="{ off: !online(row) }"
      /></span>
      <ArrowUpRight class="open-arrow" :size="15" aria-hidden="true" />
    </header>
    <div v-if="mode === 'compact'" class="compact-values">
      <span>CPU {{ numeric(row.cpu)?.toFixed(0) ?? "—" }}%</span
      ><span>{{ t.memory }} {{ ram?.toFixed(0) ?? "—" }}%</span
      ><span>↓ {{ formatBytes(row.net_in_speed, "/s") }}</span
      ><span>↑ {{ formatBytes(row.net_out_speed, "/s") }}</span>
    </div>
    <template v-else>
      <div class="meters">
        <Meter
          :label="`CPU${row.cpu_cores ? ` · ${row.cpu_cores}C` : ''}`"
          :value="numeric(row.cpu)"
          :caption="String(row.load_avg || '')"
        />
        <Meter
          :label="t.memory"
          :value="ram"
          :caption="`${formatMB(row.ram_used)} / ${formatMB(row.ram_total)}`"
        />
        <Meter
          :label="t.disk"
          :value="disk"
          :caption="`${formatMB(row.disk_used)} / ${formatMB(row.disk_total)}`"
        />
        <Meter
          v-if="record.sys.show_tf === true"
          :label="t.traffic"
          :value="percent(tf.used, tf.quota)"
          :caption="`${formatBytes(tf.used)} / ${formatBytes(tf.quota)}`"
        />
      </div>
      <div v-if="mode !== 'classic'" class="network-line">
        <span
          ><ArrowDown :size="12" />{{
            formatBytes(row.net_in_speed, "/s")
          }}</span
        ><span
          ><ArrowUp :size="12" />{{
            formatBytes(row.net_out_speed, "/s")
          }}</span
        ><small
          >↓ {{ formatBytes(row.net_rx) }} ↑
          {{ formatBytes(row.net_tx) }}</small
        >
      </div>
      <div v-if="probes.length" class="probes">
        <div class="probe" v-for="probe in probes" :key="probe.key">
          <span>{{ probe.label }}</span><b
            v-if="probe.ping !== false && probe.ping !== undefined"
            >{{ probeText(probe.ping, " ms", t.timeout) }}</b
          ><b v-else /><Spark :values="probe.values" /><span
            v-if="probe.loss !== false && probe.loss !== undefined"
            >{{ probeText(probe.loss, "%", t.timeout) }}</span
          ><span v-else />
        </div>
      </div>
      <div v-if="['detailed', 'wide'].includes(mode)" class="node-meta">
        <span
          ><img v-if="os" :src="`${record.api.origin}/os-icons/${os}`" alt="" />
          {{ row.os || "—" }}</span
        ><span>{{ t.uptime }} {{ uptime(row.boot_time) }}</span
        ><span v-if="showPrice">{{
          ["0", "-1"].includes(String(row.price))
            ? t.free
            : `${row.currency || ""} ${row.price} ${row.billing_cycle || ""}`
        }}</span
        ><span v-if="record.sys.show_expire && row.expire_date"
          >{{ t.renewal }} {{ row.expire_date }}</span
        >
      </div>
    </template>
  </article>
</template>
