<script setup>
import { computed } from "vue";
const props = defineProps({ label: String, value: Number, caption: String });
const width = computed(
  () => `${Math.max(0, Math.min(props.value ?? 0, 100))}%`,
);
</script>
<template>
  <div class="meter">
    <div class="meter-label">
      <span>{{ label }}</span><strong>{{
        value === undefined ? "—" : `${value.toFixed(0)}%`
      }}</strong>
    </div>
    <div class="meter-track" aria-hidden="true"><div :style="{ width }" /></div>
    <small>{{ caption || " " }}</small>
  </div>
</template>
