import "../css/app.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/cabin/500.css";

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
