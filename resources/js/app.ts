import "../css/app.css";
// Emit the locked font assets referenced by app.css without importing the
// @fontsource stylesheets (their bundled URLs are not served under /build).
import "@fontsource/cabin/files/cabin-latin-500-normal.woff2";
import "@fontsource/cabin/files/cabin-latin-500-normal.woff";
import "@fontsource/cabin/files/cabin-latin-ext-500-normal.woff2";
import "@fontsource/cabin/files/cabin-latin-ext-500-normal.woff";
import "@fontsource/inter/files/inter-latin-400-normal.woff2";
import "@fontsource/inter/files/inter-latin-400-normal.woff";
import "@fontsource/inter/files/inter-latin-500-normal.woff2";
import "@fontsource/inter/files/inter-latin-500-normal.woff";
import "@fontsource/inter/files/inter-latin-600-normal.woff2";
import "@fontsource/inter/files/inter-latin-600-normal.woff";
import "@fontsource/inter/files/inter-latin-ext-400-normal.woff2";
import "@fontsource/inter/files/inter-latin-ext-400-normal.woff";
import "@fontsource/inter/files/inter-latin-ext-500-normal.woff2";
import "@fontsource/inter/files/inter-latin-ext-500-normal.woff";
import "@fontsource/inter/files/inter-latin-ext-600-normal.woff2";
import "@fontsource/inter/files/inter-latin-ext-600-normal.woff";

import { createApp, h, type DefineComponent } from "vue";
import { createInertiaApp } from "@inertiajs/vue3";

const storedTheme = localStorage.getItem("logsalud-theme");
document.documentElement.dataset.theme = storedTheme === "dark" ? "dark" : "light";

createInertiaApp({
  title: (title) => (title ? `${title} · LogSalud` : "LogSalud"),
  resolve: (name) => {
    const pages = import.meta.glob<{ default: DefineComponent }>("./Pages/**/*.vue", {
      eager: true,
    });
    return pages[`./Pages/${name}.vue`]!;
  },
  setup({ el, App, props, plugin }) {
    createApp({ render: () => h(App, props) }).use(plugin).mount(el);
  },
});
