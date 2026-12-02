<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { loadTurnstile } from "../utils/api.js";
const props = defineProps({ challenge: Object, title: String });
const target = ref(null);
let widget,
  disposed = false;
onMounted(async () => {
  try {
    const api = await loadTurnstile();
    if (disposed) return;
    widget = api.render(target.value, {
      sitekey: props.challenge.key,
      theme: "auto",
      callback: props.challenge.resolve,
      "error-callback": () => {
        props.challenge.reject(new Error("Turnstile challenge failed"));
        return true;
      },
      "expired-callback": () => api.reset(widget),
    });
  } catch (err) {
    if (!disposed) props.challenge.reject(err);
  }
});
onUnmounted(() => {
  disposed = true;
  if (widget !== undefined) window.turnstile?.remove(widget);
});
</script>
<template>
  <div class="challenge-backdrop">
    <section
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      class="paper challenge"
    >
      <h2>{{ title }}</h2>
      <div ref="target" />
    </section>
  </div>
</template>
