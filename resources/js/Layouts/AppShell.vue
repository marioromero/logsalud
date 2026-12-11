<script setup lang="ts">
import { ref } from "vue";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-vue-next";

const mobileOpen = ref(false);
const collapsed = ref(false);

function closeMobile(): void {
  mobileOpen.value = false;
}
</script>

<template>
  <div class="min-h-screen bg-canvas text-ink">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
      <div class="flex min-w-0 items-center gap-2">
        <button
          type="button"
          data-testid="nav-toggle"
          class="rounded-lg border border-line p-1.5 text-ink md:hidden"
          aria-controls="app-sidebar"
          :aria-expanded="mobileOpen"
          aria-label="Abrir menú de navegación"
          @click="mobileOpen = !mobileOpen"
        >
          <Menu class="size-5" aria-hidden="true" />
        </button>
        <slot name="brand" />
      </div>
      <div class="flex items-center gap-2">
        <slot name="actions" />
        <button
          type="button"
          data-testid="nav-collapse"
          class="hidden rounded-lg border border-line p-1.5 text-ink md:inline-flex"
          :aria-pressed="collapsed"
          :aria-label="collapsed ? 'Expandir navegación' : 'Plegar navegación'"
          @click="collapsed = !collapsed"
        >
          <PanelLeftOpen v-if="collapsed" class="size-5" aria-hidden="true" />
          <PanelLeftClose v-else class="size-5" aria-hidden="true" />
        </button>
      </div>
    </header>

    <div class="relative mx-auto flex max-w-7xl">
      <button
        v-if="mobileOpen"
        type="button"
        class="fixed inset-0 z-30 bg-black/40 md:hidden"
        aria-label="Cerrar navegación"
        @click="closeMobile"
      />
      <aside
        id="app-sidebar"
        data-testid="sidebar"
        class="shrink-0 border-r border-line bg-surface p-4"
        :class="[
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 block w-64 overflow-y-auto shadow-xl' : 'hidden md:block',
          collapsed ? 'md:w-14' : 'md:w-56',
        ]"
        aria-label="Secciones del catálogo"
        @click="closeMobile"
      >
        <div class="mb-2 flex justify-end md:hidden">
          <button
            type="button"
            data-testid="nav-close"
            class="rounded p-1 text-muted hover:text-ink"
            aria-label="Cerrar menú"
            @click.stop="closeMobile"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
        </div>
        <div v-show="!collapsed">
          <slot name="sidebar" :close="closeMobile" />
        </div>
      </aside>
      <main class="min-w-0 flex-1 p-4 md:p-6">
        <slot />
      </main>
    </div>

    <footer class="border-t border-line bg-surface px-4 py-3 text-center text-xs text-muted">
      <slot name="footer" />
    </footer>
  </div>
</template>
