<script setup>
import { computed, provide, ref, watchEffect } from "vue";
import { useRoute } from "vue-router";
import {
  Moon,
  Sun,
  Monitor,
  Wrench,
  LayoutGrid,
  Globe2,
  ChartNoAxesCombined,
  Wifi,
} from "lucide-vue-next";
import { useMonitor, MONITOR } from "./composables/useMonitor.js";
import { adminUrl } from "./utils/api.js";
import { labels } from "./utils/i18n.js";
import Challenge from "./components/Challenge.vue";
const route = useRoute(),
  monitor = useMonitor(route);
const { active, status, paused, challenges } = monitor;
const site = computed(
  () =>
    monitor.target()?.record ||
    monitor.records.find((s) => s.config) ||
    monitor.records[0],
);
const opts = computed(() => site.value?.config?.theme_options?.rakugaki || {});
const preferredLanguage = computed(
  () => site.value?.config?.default_language || "auto",
);
const zh = computed(() =>
  /^zh/i.test(
    preferredLanguage.value === "auto"
      ? navigator.language
      : preferredLanguage.value,
  ),
);
const t = computed(() => (zh.value ? labels.zh : labels.en));
const title = computed(() => site.value?.config?.site_title || initialTitle);
const initialTitle = document.title;
const preferred = computed(() =>
  ["dark", "light"].includes(site.value?.config?.preferred_theme)
    ? site.value.config.preferred_theme
    : "auto",
);
const appearance = ref(null),
  globeOverride = ref(null),
  layoutOverride = ref(null);
const layouts = [
  "latencyCard",
  "classic",
  "plain",
  "detailed",
  "wide",
  "compact",
];
const globe = computed(() => globeOverride.value ?? opts.value.globe !== false);
const layout = computed(
  () =>
    layoutOverride.value ??
    (layouts.includes(opts.value.layout) ? opts.value.layout : "latencyCard"),
);
const mode = computed(() => appearance.value ?? preferred.value);
const nextMode = () => {
  appearance.value = { auto: "light", light: "dark", dark: "auto" }[mode.value];
};
const up = computed(() => Object.values(status).includes("live"));
const broken = computed(() => Object.values(status).includes("offline"));
const admin = computed(() => adminUrl(site.value?.api.origin));
const media = matchMedia("(prefers-color-scheme: dark)"),
  systemDark = ref(media.matches);
media.addEventListener("change", (e) => {
  systemDark.value = e.matches;
});
watchEffect(() => {
  document.documentElement.lang = zh.value ? "zh-CN" : "en";
  document.documentElement.classList.toggle(
    "dark",
    mode.value === "dark" || (mode.value === "auto" && systemDark.value),
  );
  document.title =
    active.row && route.params.id
      ? `${active.row.name} · ${title.value}`
      : title.value;
});
const bg = document.querySelector('meta[name="backgroundImage"]')?.content;
if (bg && /^https?:\/\//i.test(bg))
  document.body.style.backgroundImage = `url(${JSON.stringify(bg)})`;
provide(MONITOR, { ...monitor, site, t, globe, layout });
</script>

<template>
  <header class="mast">
    <div class="shell mast-inner">
      <RouterLink class="brand" to="/" :aria-label="title"
        ><span class="brand-mark"><ChartNoAxesCombined :size="20" /></span
        ><span class="brand-title">{{ title }}</span></RouterLink
      >
      <div class="tools">
        <span v-if="up" class="live-caption"
          ><i class="dot" />{{ t.live }}</span
        >
        <button
          v-if="!route.params.id"
          class="round"
          type="button"
          :aria-pressed="globe"
          :title="t.globe"
          :aria-label="t.globe"
          @click="globeOverride = !globe"
        >
          <Globe2 :size="17" />
        </button>
        <label
          v-if="!route.params.id"
          class="round layout-control"
          :title="t.layout"
          ><LayoutGrid :size="17" /><select
            :aria-label="t.layout"
            :value="layout"
            @change="layoutOverride = $event.target.value"
          >
            <option v-for="item in layouts" :key="item" :value="item">
              {{ t[item] }}
            </option>
          </select></label
        >
        <a
          v-if="
            opts.enableAdminButton !== false &&
            site?.config?.theme_options?.enableAdminButton !== false
          "
          class="round"
          :href="admin"
          :title="t.admin"
          :aria-label="t.admin"
          ><Wrench :size="17"
        /></a>
        <button
          class="round"
          type="button"
          :title="`${t.theme}: ${t[mode]}`"
          :aria-label="`${t.theme}: ${t[mode]}`"
          @click="nextMode"
        >
          <Sun v-if="mode === 'light'" :size="17" /><Moon
            v-else-if="mode === 'dark'"
            :size="17"
          /><Monitor v-else :size="17" />
        </button>
      </div>
    </div>
  </header>
  <main class="shell page">
    <div v-if="paused || broken" role="status" class="paper banner">
      <Wifi :size="17" /> {{ paused ? t.timed : t.offline }}
      <button
        class="chip"
        type="button"
        @click="paused ? monitor.resume() : monitor.reconnect()"
      >
        {{ paused ? t.continue : t.retry }}
      </button>
    </div>
    <div v-if="active.error" class="paper banner error" role="alert">
      {{ t.failure }} · {{ active.error.message }}
    </div>
    <RouterView />
  </main>
  <footer class="shell foot">
    <a
      href="https://github.com/huilang-me/CF-Server-Monitor/"
      :title="site?.config?.version"
      >Powered by CF Server Monitor</a
    ><a href="https://github.com/akanotanin/monitor-theme-rakugaki">{{
      t.style
    }}</a>
  </footer>
  <Challenge
    v-if="challenges[0]"
    :key="challenges[0].origin"
    :challenge="challenges[0]"
    :title="t.verify"
  />
</template>
