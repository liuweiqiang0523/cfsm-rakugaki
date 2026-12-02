<script setup>
import { computed } from "vue";
import { numeric } from "../utils/server.js";
const props = defineProps({ values: Array });
const trace = computed(() => {
  const values = (props.values || []).map(numeric);
  const data = values.filter((v) => v !== undefined);
  if (!data.length) return { paths: [], dots: [] };
  const min = Math.min(...data),
    range = Math.max(1, Math.max(...data) - min);
  const paths = [],
    dots = [];
  let segment = [];
  for (const [idx, v] of values.entries()) {
    if (v === undefined) {
      if (segment.length) paths.push(segment);
      segment = [];
      continue;
    }
    segment.push([
      2 + (106 * idx) / Math.max(1, values.length - 1),
      6 + 10 * (1 - (v - min) / range),
    ]);
  }
  if (segment.length) paths.push(segment);
  for (const part of paths) if (part.length === 1) dots.push(part[0]);
  return {
    paths: paths
      .filter((part) => part.length > 1)
      .map((part) => part.map(([x, y]) => `${x},${y}`).join(" ")),
    dots,
  };
});
</script>
<template>
  <svg
    viewBox="0 0 110 20"
    preserveAspectRatio="none"
    class="spark"
    aria-hidden="true"
  >
    <polyline v-for="path in trace.paths" :key="path" :points="path" />
    <circle v-for="[x, y] in trace.dots" :key="x" :cx="x" :cy="y" r="1.5" />
  </svg>
</template>
