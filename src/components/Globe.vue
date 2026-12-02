<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { Compass } from "lucide-vue-next";
import {
  camera,
  clampLat,
  globeNodes,
  globeProfile,
  graticule,
  landPaths,
  layoutLabels,
  prepareRings,
  regionOf,
  regionRows,
  VIEW,
  wrapLon,
} from "../utils/globe.ts";
import { WORLD_OUTLINES } from "../utils/world.ts";
const props = defineProps({ nodes: Array, t: Object, selected: String });
const emit = defineEmits(["select", "open"]);
const prep = prepareRings(WORLD_OUTLINES),
  profile = globeProfile("medium"),
  sides = new Map();
const element = ref(null),
  lon = ref(112),
  lat = ref(24);
const normalized = computed(() =>
  props.nodes.map((n) => ({ ...n, country: n.country?.toUpperCase() || "" })),
);
const rows = computed(() => regionRows(normalized.value));
const pins = computed(() => globeNodes(normalized.value));
const projection = computed(() => camera(lon.value, lat.value));
const land = computed(() => landPaths(projection.value, prep));
const grid = computed(() => graticule(projection.value, profile, null));
const placed = computed(() =>
  layoutLabels(projection.value, pins.value, sides, 110),
);
let interval,
  observer,
  inView = false,
  drag,
  ignoreClick = false,
  userMoved = false;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
function rotation() {
  clearTimeout(interval);
  if (!inView || reduced.matches || drag || props.selected || document.hidden)
    return;
  interval = setTimeout(() => {
    lon.value = wrapLon(lon.value + 0.37);
    rotation();
  }, profile.idleMs);
}
function aim(row) {
  [lon.value, lat.value] = row.aim;
  emit("select", props.selected === row.region.key ? "" : row.region.key);
}
function choose(pin) {
  if (ignoreClick) return;
  if (pin.count === 1) {
    const node = normalized.value.find((n) => n.id === pin.id);
    if (node) emit("open", node.id);
  } else {
    [lon.value, lat.value] = pin.ll;
    emit("select", pin.region.key);
  }
}
function start(e) {
  if (e.button !== 0) return;
  ignoreClick = false;
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    lon: lon.value,
    lat: lat.value,
  };
  rotation();
}
function move(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!ignoreClick && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
  if (
    e.pointerType === "touch" &&
    !ignoreClick &&
    Math.abs(dy) > Math.abs(dx)
  ) {
    end(e);
    return;
  }
  if (!ignoreClick) e.currentTarget.setPointerCapture(e.pointerId);
  ignoreClick = userMoved = true;
  lon.value = wrapLon(drag.lon - dx * 0.58);
  lat.value = clampLat(drag.lat + dy * 0.4);
}
function end() {
  drag = null;
  rotation();
}
watch(() => props.selected, rotation);
watch(
  rows,
  (value) => {
    if (!userMoved && value.length) {
      [lon.value, lat.value] = value[0].aim;
      userMoved = true;
    }
  },
  { immediate: true },
);
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    rotation();
  });
  observer.observe(element.value);
  document.addEventListener("visibilitychange", rotation);
  reduced.addEventListener("change", rotation);
});
onUnmounted(() => {
  clearTimeout(interval);
  observer?.disconnect();
  document.removeEventListener("visibilitychange", rotation);
  reduced.removeEventListener("change", rotation);
});
</script>
<template>
  <section ref="element" class="paper atlas" :aria-label="t.atlas">
    <div class="atlas-map">
      <header class="atlas-head">
        <span><Compass :size="17" />{{ t.atlas }}</span
        ><small>FIELD NOTES / 01</small>
      </header>
      <svg
        class="globe"
        viewBox="0 0 460 240"
        :aria-label="t.atlas"
        @pointerdown="start"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="end"
        @pointerleave="!ignoreClick && end()"
      >
        <defs>
          <radialGradient id="globe-light" cx="32%" cy="26%" r="78%">
            <stop offset="0" stop-color="white" stop-opacity=".2" />
            <stop offset="1" stop-color="black" stop-opacity=".1" />
          </radialGradient>
        </defs>
        <circle :cx="VIEW.cx" :cy="VIEW.cy" :r="VIEW.r + 4" class="globe-rim" />
        <circle :cx="VIEW.cx" :cy="VIEW.cy" :r="VIEW.r" class="globe-ocean" />
        <path :d="land.fill" class="globe-land" />
        <path :d="land.stroke" class="globe-coast" />
        <path
          v-for="(line, i) in grid"
          :key="i"
          :d="line.d"
          class="globe-grid"
        />
        <circle
          :cx="VIEW.cx"
          :cy="VIEW.cy"
          :r="VIEW.r"
          fill="url(#globe-light)"
          pointer-events="none"
        />
        <g
          v-for="pin in placed"
          :key="pin.id"
          class="map-pin"
          :class="{ off: !pin.online }"
          role="link"
          tabindex="0"
          :aria-label="pin.display"
          @click="choose(pin)"
          @keydown.enter="
            ignoreClick = false;
            choose(pin);
          "
        >
          <title>{{ pin.display }}</title>
          <path
            v-if="!pin.hidden"
            :d="`M${pin.px},${pin.py} L${pin.lx + (pin.end ? 7 : -7)},${pin.ly} L${pin.lx},${pin.ly}`"
          />
          <circle :cx="pin.px" :cy="pin.py" r="8" fill="transparent" />
          <circle
            :cx="pin.px"
            :cy="pin.py"
            :r="pin.count > 1 ? 5 : 3.8"
            class="pin-dot"
          />
          <text
            v-if="!pin.hidden"
            :x="pin.lx"
            :y="pin.ly + 3"
            :text-anchor="pin.end ? 'end' : 'start'"
          >
            {{ pin.label }}
          </text>
        </g>
      </svg>
      <p class="atlas-hint">{{ t.drag }}</p>
    </div>
    <aside class="atlas-regions">
      <div class="atlas-head">
        <span>{{ t.coordinates }}</span><small
          >{{ rows.length }} {{ t.regions }}</small
        >
      </div>
      <div class="region-list">
        <button
          v-for="row in rows"
          :key="row.region.key"
          type="button"
          class="region"
          :aria-pressed="selected === row.region.key"
          @click="aim(row)"
        >
          <i class="dot" :class="{ off: row.offline > 0 }" /><span>{{
            row.region.label || row.region.key
          }}</span
          ><b>{{ row.count }}</b>
        </button>
      </div>
    </aside>
  </section>
</template>
