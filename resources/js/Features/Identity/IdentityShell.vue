<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from "vue";
import {
  Activity,
  CalendarDays,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  SquareStack,
  Table,
  Users,
  X,
} from "lucide-vue-next";
import BrandMark from "../../Components/BrandMark.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import ThemeToggle from "../../Components/ThemeToggle.vue";
import AppButton from "../../Components/AppButton.vue";
import LogoMark from "./LogoMark.vue";
import type { ModuleCapability } from "../Shared/identity";
import { useIdentityPreview } from "./useIdentityPreview";

const props = defineProps<{ active: string }>();
const emit = defineEmits<{ (event: "navigate", moduleId: string): void }>();

const preview = useIdentityPreview();
const { activePractice, session, navigation, roleLabel, signOut, expireSession } = preview;

const mobileOpen = ref(false);
const collapsed = ref(false);

const FALLBACK_HEADER_HEIGHT = 68;
const headerHeight = ref(FALLBACK_HEADER_HEIGHT);
const headerEl = ref<HTMLElement | null>(null);
let headerObserver: ResizeObserver | null = null;

const shellStyle = computed<Record<string, string>>(() => ({
  "--identity-header-h": `${headerHeight.value}px`,
}));

function syncHeaderHeight(): void {
  const measured = headerEl.value?.offsetHeight ?? 0;
  headerHeight.value = measured > 0 ? measured : FALLBACK_HEADER_HEIGHT;
}

onMounted(() => {
  syncHeaderHeight();
  if (typeof ResizeObserver !== "undefined" && headerEl.value) {
    headerObserver = new ResizeObserver(syncHeaderHeight);
    headerObserver.observe(headerEl.value);
  }
  window.addEventListener("resize", syncHeaderHeight);
});

onBeforeUnmount(() => {
  headerObserver?.disconnect();
  headerObserver = null;
  window.removeEventListener("resize", syncHeaderHeight);
});

function isActive(item: ModuleCapability): boolean {
  // Only the rendered destination is highlighted; disabled modules never are.
  return item.availability === "available" && props.active === item.id;
}

const icons: Record<string, Component> = {
  overview: LayoutDashboard,
  practice_settings: Palette,
  team: Users,
  agenda: CalendarDays,
  patients: SquareStack,
  clinical: Activity,
  reports: Table,
  messages: MessagesSquare,
};

function closeMobile(): void {
  mobileOpen.value = false;
}

function goTo(moduleId: string): void {
  emit("navigate", moduleId);
  closeMobile();
}
</script>

<template>
  <div
    data-testid="identity-shell"
    class="min-h-dvh bg-canvas text-ink"
    :style="shellStyle"
  >
    <header
      ref="headerEl"
      data-testid="identity-header"
      class="sticky top-0 z-20 flex min-h-[68px] flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 sm:gap-3 sm:px-7"
    >
      <div class="flex min-w-0 items-center gap-2">
        <button
          type="button"
          data-testid="identity-nav-toggle"
          class="rounded-lg border border-line p-1.5 text-ink md:hidden"
          aria-controls="identity-sidebar"
          :aria-expanded="mobileOpen"
          aria-label="Abrir menú de navegación de la práctica"
          @click="mobileOpen = !mobileOpen"
        >
          <Menu class="size-5" aria-hidden="true" />
        </button>
        <LogoMark
          :logo="activePractice.logo"
          :name="activePractice.displayName"
          size="md"
          test-id="shell-logo"
        />
        <div class="min-w-0">
          <p data-testid="shell-practice-name" class="truncate text-sm font-semibold text-ink">
            {{ activePractice.displayName }}
          </p>
          <p class="truncate text-xs text-muted">Intranet de la práctica · vista sintética</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <StatusBadge v-if="session" :label="roleLabel" tone="info" data-testid="shell-role" />
        <ThemeToggle />
        <AppButton
          variant="ghost"
          size="sm"
          data-testid="session-expire"
          @click="expireSession"
        >
          Simular expiración
        </AppButton>
        <AppButton
          variant="ghost"
          size="sm"
          data-testid="session-signout"
          @click="signOut"
        >
          Salir
        </AppButton>
        <button
          type="button"
          data-testid="identity-nav-collapse"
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
        id="identity-sidebar"
        data-testid="identity-sidebar"
        class="shrink-0 flex-col border-r border-line bg-surface md:sticky md:top-[var(--identity-header-h)] md:z-10 md:h-[calc(100dvh-var(--identity-header-h))] md:self-start md:overflow-hidden"
        :class="[
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex w-64 overflow-y-auto shadow-xl' : 'hidden md:flex',
          collapsed ? 'md:w-[76px]' : 'md:w-[248px]',
        ]"
        aria-label="Navegación de la práctica"
      >
        <div class="flex h-[68px] shrink-0 items-center justify-between gap-2 border-b border-line px-4">
          <div class="flex min-w-0 items-center gap-2">
            <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-[var(--ls-primary-ink)]">
              <LayoutDashboard class="size-4" aria-hidden="true" />
            </span>
            <span
              class="truncate text-xs font-medium text-muted"
              :class="collapsed ? 'md:sr-only' : ''"
            >
              Navegación
            </span>
          </div>
          <button
            type="button"
            data-testid="identity-nav-close"
            class="rounded p-1 text-muted hover:text-ink md:hidden"
            aria-label="Cerrar menú"
            @click.stop="closeMobile"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
        </div>

        <nav class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Secciones de la práctica">
          <button
            v-for="item in navigation"
            :key="item.id"
            type="button"
            :data-testid="'nav-' + item.id"
            :data-active="isActive(item) ? 'true' : undefined"
            :disabled="item.availability === 'unavailable'"
            :aria-current="isActive(item) ? 'page' : undefined"
            :title="item.availability === 'unavailable' ? item.label + ': aún no implementado en esta vista previa' : item.label"
            class="nav-accent relative flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
            :class="isActive(item) ? 'tint-primary font-semibold text-primary' : 'text-muted hover:tint-primary hover:text-ink'"
            @click="goTo(item.id)"
          >
            <span
              v-if="isActive(item)"
              aria-hidden="true"
              class="absolute inset-y-1 left-0 w-0.5 rounded-full bg-brand"
            />
            <component :is="icons[item.id]" class="size-4 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate" :class="collapsed ? 'md:sr-only' : ''">
              {{ item.label }}
            </span>
            <span
              v-if="item.availability === 'unavailable'"
              class="shrink-0 rounded-full border border-line bg-canvas px-1.5 py-0.5 text-[10px] text-muted"
              :class="collapsed ? 'md:sr-only' : ''"
            >
              No implementado
            </span>
          </button>
        </nav>

        <div class="border-t border-line p-3">
          <p class="text-xs text-muted" :class="collapsed ? 'md:sr-only' : ''">
            Sesión sintética de {{ session?.displayName }}
          </p>
          <p class="mt-1 text-xs text-muted" :class="collapsed ? 'md:sr-only' : ''">
            Práctica asignada: {{ activePractice.displayName }}
          </p>
        </div>
      </aside>

      <div class="flex min-w-0 flex-1 flex-col">
        <main
          id="identity-main"
          data-testid="identity-main"
          tabindex="-1"
          class="min-w-0 flex-1 px-4 py-6 outline-none sm:px-7 lg:px-9 lg:py-8"
        >
          <slot />
        </main>

        <footer
          data-testid="identity-footer"
          class="border-t border-line bg-surface px-4 py-4 text-center text-xs text-muted sm:px-7"
        >
          <span>Servicio implementado por </span>
          <span class="rounded bg-white px-1.5 py-0.5">
            <BrandMark class="text-sm" data-testid="shell-wordmark" />
          </span>
        </footer>
      </div>
    </div>
  </div>
</template>
