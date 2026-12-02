<script setup>
import { computed, ref } from "vue";
import { numeric } from "../utils/server.js";
const props = defineProps({
  rows: Array,
  lines: Array,
  title: String,
  empty: String,
  timeout: String,
  unit: String,
});
const hover = ref(null);
const points = computed(() =>
  [...props.rows]
    .filter((r) => numeric(r.timestamp) !== undefined)
    .sort((a, b) => a.timestamp - b.timestamp),
);
const series = computed(() =>
  props.lines
    .map((line) => ({
      ...line,
      values: points.value.map((row) => line.get(row)),
    }))
    .filter((line) => line.values.some((v) => v !== undefined && v !== false)),
);
const domain = computed(() => {
  let max = 1;
  for (const s of series.value)
    for (const v of s.values) max = Math.max(max, numeric(v) ?? 0);
  return max;
});
const x = (i) =>
  8 +
  544 *
    (points.value.length === 1
      ? 0.5
      : (points.value[i].timestamp - points.value[0].timestamp) /
        Math.max(1, points.value.at(-1).timestamp - points.value[0].timestamp));
const y = (n) => 131 - (n / domain.value) * 117;
const plot = computed(() =>
  series.value.map((s) => {
    let path = "",
      pen = false;
    const isolated = [],
      gaps = [];
    s.values.forEach((v, i) => {
      const n = numeric(v);
      if (n === undefined) {
        if (v === null) gaps.push(x(i));
        pen = false;
        return;
      }
      if (
        numeric(s.values[i - 1]) === undefined &&
        numeric(s.values[i + 1]) === undefined
      )
        isolated.push([x(i), y(n)]);
      path += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(n).toFixed(1)}`;
      pen = true;
    });
    return { ...s, path, isolated, gaps };
  }),
);
const format = (v) =>
  v === null
    ? props.timeout
    : numeric(v) === undefined
      ? "—"
      : `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}${props.unit || ""}`;
const selected = computed(() =>
  hover.value === null
    ? points.value.length - 1
    : Math.min(hover.value, points.value.length - 1),
);
function inspect(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * 560;
  let nearest = 0;
  for (let i = 1; i < points.value.length; i++)
    if (Math.abs(x(i) - mx) < Math.abs(x(nearest) - mx)) nearest = i;
  hover.value = nearest;
}
const time = (i) =>
  points.value[i]
    ? new Date(Number(points.value[i].timestamp)).toLocaleString(undefined, {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
</script>
<template>
  <section class="paper plot">
    <h3>{{ title }}</h3>
    <template v-if="plot.length">
      <div class="plot-key">
        <span v-for="s in plot" :key="s.key" :style="{ '--line': s.color }"
          ><i>{{ s.label }}</i
          ><b>{{ format(s.values[selected]) }}</b></span
        >
      </div>
      <svg
        viewBox="0 0 560 146"
        preserveAspectRatio="none"
        :aria-label="title"
        @pointermove="inspect"
        @pointerleave="hover = null"
      >
        <path class="plot-grid" d="M8 14H552M8 53H552M8 92H552M8 131H552" />
        <g v-for="s in plot" :key="s.key" :style="{ color: s.color }">
          <path class="plot-line" :d="s.path" />
          <circle
            v-for="([px, py], i) in s.isolated"
            :key="`dot${i}`"
            :cx="px"
            :cy="py"
            r="2.5"
            fill="currentColor"
          />
          <path
            v-for="(px, i) in s.gaps"
            :key="i"
            class="plot-gap"
            :d="`M${px - 2} 133l4 4m0 -4l-4 4`"
          >
            <title>{{ timeout }}</title>
          </path>
        </g>
        <path
          v-if="hover !== null && selected >= 0"
          class="plot-cursor"
          :d="`M${x(selected)} 8v125`"
        />
      </svg>
      <div class="plot-times">
        <span>{{ time(0) }}</span><span v-if="hover !== null">{{
          time(selected)
        }}</span
        ><span>{{ time(points.length - 1) }}</span>
      </div>
    </template>
    <p v-else class="muted">{{ empty }}</p>
  </section>
</template>
