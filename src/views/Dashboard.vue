<script setup>
import { computed, inject, ref } from "vue";
import { useRouter } from "vue-router";
import {
  Search,
  Server,
  Activity,
  ArrowDownUp,
  Network,
} from "lucide-vue-next";
import { MONITOR } from "../composables/useMonitor.js";
import { formatBytes, online } from "../utils/server.js";
import { regionOf } from "../utils/globe.ts";
import Globe from "../components/Globe.vue";
import NodeCard from "../components/NodeCard.vue";
const { records, active, t, globe, layout, entries } = inject(MONITOR);
const router = useRouter(),
  search = ref(""),
  group = ref(null),
  region = ref("");
const nodes = computed(entries);
const groups = computed(() => [
  ...new Set(nodes.value.map(({ node }) => node.server_group).filter(Boolean)),
]);
const subset = computed(() =>
  nodes.value
    .filter(
      ({ node }) => group.value === null || node.server_group === group.value,
    )
    .filter(
      ({ node }) =>
        !search.value.trim() ||
        [node.name, node.region, node.tags, node.os].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(search.value.trim().toLowerCase()),
        ),
    ),
);
const atlas = computed(() =>
  subset.value.map(({ node, key }) => ({
    id: key,
    name: node.name,
    country: node.region,
    group: node.server_group,
    online: online(node),
  })),
);
const visible = computed(() =>
  region.value
    ? subset.value.filter(
        ({ key }) =>
          regionOf(atlas.value.find((n) => n.id === key))?.key === region.value,
      )
    : subset.value,
);
const stats = computed(() =>
  Object.fromEntries(
    [
      "total",
      "online",
      "offline",
      "globalSpeedIn",
      "globalSpeedOut",
      "globalNetRx",
      "globalNetTx",
    ].map((k) => [
      k,
      records.reduce((sum, s) => sum + (Number(s.stats[k]) || 0), 0),
    ]),
  ),
);
const routeFor = ({ i, node }) => ({
  path: `/server/${encodeURIComponent(node.id)}`,
  query: i ? { site: i } : {},
});
function open(key) {
  const entry = nodes.value.find((n) => n.key === key);
  if (entry) void router.push(routeFor(entry));
}
</script>
<template>
  <section
    v-if="active.busy && !nodes.length"
    class="paper empty"
    role="status"
  >
    {{ t.loading }}…
  </section>
  <template v-else>
    <Globe
      v-if="globe && atlas.length"
      :nodes="atlas"
      :t="t"
      :selected="region"
      @select="region = $event"
      @open="open"
    />
    <section v-if="nodes.length" class="overview" :aria-label="t.details">
      <div class="paper note note-oat">
        <span><Server :size="15" />{{ t.total }}</span
        ><strong>{{ stats.total }}</strong>
      </div>
      <div class="paper note note-mint">
        <span><Activity :size="15" />{{ t.online }} / {{ t.offline }}</span
        ><strong
          >{{ stats.online }} <small>/ {{ stats.offline }}</small></strong
        >
      </div>
      <div class="paper note note-sky">
        <span><Network :size="15" />{{ t.speed }}</span
        ><strong class="note-wide"
          >↓ {{ formatBytes(stats.globalSpeedIn, "/s") }} · ↑
          {{ formatBytes(stats.globalSpeedOut, "/s") }}</strong
        >
      </div>
      <div class="paper note note-peach">
        <span><ArrowDownUp :size="15" />{{ t.traffic }}</span
        ><strong class="note-wide"
          >↓ {{ formatBytes(stats.globalNetRx) }} · ↑
          {{ formatBytes(stats.globalNetTx) }}</strong
        >
      </div>
    </section>
    <div v-if="nodes.length" class="filters" :aria-label="t.filter">
      <div class="groups">
        <button
          type="button"
          class="chip"
          :aria-pressed="group === null && !region"
          @click="
            group = null;
            region = '';
          "
        >
          {{ t.all }} <small>{{ nodes.length }}</small></button
        ><button
          v-for="item in groups"
          :key="item"
          type="button"
          class="chip"
          :aria-pressed="group === item"
          @click="
            group = item;
            region = '';
          "
        >
          {{ item }}</button
        ><button
          v-if="region"
          type="button"
          class="chip"
          aria-pressed="true"
          @click="region = ''"
        >
          {{ region }} ×
        </button>
      </div>
      <label class="search"
        ><Search :size="15" /><input
          v-model="search"
          type="search"
          :aria-label="t.search"
          :placeholder="t.search"
          @input="region = ''"
      /></label>
    </div>
    <section v-if="visible.length" class="nodes" :class="`grid-${layout}`">
      <NodeCard
        v-for="entry in visible"
        :key="entry.key"
        :entry="entry"
        :mode="layout"
      />
    </section>
    <div v-else-if="!active.error" class="paper empty">{{ t.none }}</div>
  </template>
</template>
