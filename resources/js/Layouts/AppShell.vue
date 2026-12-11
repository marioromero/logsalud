<script setup lang="ts">
import { ref } from "vue";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-vue-next";

const mobileOpen = ref(false);
const collapsed = ref(false);

function closeMobile(): void {
  mobileOpen.value = false;
}

function skipToMain(): void {
  document.getElementById("main")?.focus();
}
</script>

<template>
  <div class="min-h-dvh bg-canvas text-ink">
    <a
      href="#main"
      class="sr-only z-50 rounded bg-surface p-3 focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      @click.prevent="skipToMain()"
    >
      Saltar al contenido
    </a>

    <header
      class="sticky top-0 z-20 flex min-h-[68px] flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 sm:gap-3 sm:px-7"
    >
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

    <div class="relative mx-auto flex max-w-[1512px]">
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
        class="shrink-0 flex-col border-r border-line bg-surface"
        :class="[
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex w-64 overflow-y-auto shadow-xl' : 'hidden md:flex',
          collapsed ? 'md:w-[76px]' : 'md:w-[248px]',
        ]"
        aria-label="Secciones del catálogo"
      >
        <div class="flex h-[68px] shrink-0 items-center justify-between gap-2 border-b border-line px-4">
          <slot name="sidebar-brand" :collapsed="collapsed" />
          <button
            type="button"
            data-testid="nav-close"
            class="rounded p-1 text-muted hover:text-ink md:hidden"
            aria-label="Cerrar menú"
            @click.stop="closeMobile"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto">
          <slot name="sidebar" :close="closeMobile" :collapsed="collapsed" />
        </div>
      </aside>
      <main id="main" tabindex="-1" class="min-w-0 flex-1 px-4 py-6 outline-none sm:px-7 lg:px-9 lg:py-8">
        <slot />
      </main>
    </div>

    <footer class="border-t border-line bg-surface px-4 py-4 text-center text-xs text-muted sm:px-7">
      <slot name="footer" />
    </footer>
  </div>
</template>
