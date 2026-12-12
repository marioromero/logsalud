<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, type Component } from "vue";
import {
  Activity,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  SquareStack,
  Table,
  Users,
  X,
} from "lucide-vue-next";
import BrandMark from "../../Components/BrandMark.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import ThemeToggle from "../../Components/ThemeToggle.vue";
import LogoMark from "./LogoMark.vue";
import type { ModuleCapability } from "../Shared/identity";
import { useIdentityPreview } from "./useIdentityPreview";

const props = defineProps<{ active: string }>();
const emit = defineEmits<{
  (event: "navigate", moduleId: string): void;
  (event: "view-public"): void;
}>();

const preview = useIdentityPreview();
const { activePractice, session, navigation, roleLabel, signOut } = preview;

const mobileOpen = ref(false);
const collapsed = ref(false);
const compact = ref(false);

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

// Stable scroll thresholds: compact only after real downward travel, restore at
// the top or on clear upward intent. The anchor prevents header-height clamp or
// scroll-anchoring at the document bottom from oscillating the state.
const COMPACT_START = 120;
const EXPAND_AT_TOP = 24;
const DOWN_DELTA = 8;
const UP_DELTA = 64;
let lastScrollY = 0;
let compactAnchorY = 0;
let scrollFrame = 0;

function evaluateScroll(): void {
  scrollFrame = 0;
  const y = window.scrollY;
  const delta = y - lastScrollY;
  if (y <= EXPAND_AT_TOP) {
    compact.value = false;
    compactAnchorY = 0;
  } else if (compact.value) {
    if (y < compactAnchorY - UP_DELTA) {
      compact.value = false;
    }
  } else if (y > COMPACT_START && delta > DOWN_DELTA && y > compactAnchorY + DOWN_DELTA) {
    compact.value = true;
    compactAnchorY = y;
  }
  lastScrollY = y;
}

function onScroll(): void {
  if (scrollFrame) {
    return;
  }
  scrollFrame = requestAnimationFrame(evaluateScroll);
}

const menuOpen = ref(false);
const menuContainer = ref<HTMLElement | null>(null);
const menuTrigger = ref<HTMLButtonElement | null>(null);
const logoutButton = ref<HTMLButtonElement | null>(null);

const userInitial = computed(() => {
  const name = session.value?.displayName?.trim() ?? "";
  return (name.charAt(0) || "U").toUpperCase();
});

function openMenu(focusFirst = false): void {
  menuOpen.value = true;
  if (focusFirst) {
    void nextTick(() => logoutButton.value?.focus());
  }
}

function closeMenu(returnFocus = false): void {
  if (!menuOpen.value) {
    return;
  }
  menuOpen.value = false;
  if (returnFocus) {
    void nextTick(() => menuTrigger.value?.focus());
  }
}

function toggleMenu(): void {
  if (menuOpen.value) {
    closeMenu();
  } else {
    openMenu();
  }
}

function onMenuTriggerKeydown(event: KeyboardEvent): void {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    openMenu(true);
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    closeMenu(true);
  }
}

function onMenuKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.preventDefault();
    closeMenu(true);
  }
}

function onDocumentPointerDown(event: PointerEvent): void {
  if (!menuOpen.value) {
    return;
  }
  const target = event.target as Node | null;
  if (target && menuContainer.value?.contains(target)) {
    return;
  }
  closeMenu();
}

function onLogout(): void {
  closeMenu();
  signOut();
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function scrollToTop(): void {
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

const overviewItem = computed(
  () => navigation.value.find((item) => item.id === "overview") ?? null,
);
const secondaryNavigation = computed(() =>
  navigation.value.filter((item) => item.id !== "overview"),
);

onMounted(() => {
  syncHeaderHeight();
  lastScrollY = window.scrollY;
  if (lastScrollY > COMPACT_START) {
    compact.value = true;
    compactAnchorY = lastScrollY;
  } else {
    evaluateScroll();
  }
  if (typeof ResizeObserver !== "undefined" && headerEl.value) {
    headerObserver = new ResizeObserver(syncHeaderHeight);
    headerObserver.observe(headerEl.value);
  }
  window.addEventListener("resize", syncHeaderHeight);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("pointerdown", onDocumentPointerDown);
});

onBeforeUnmount(() => {
  headerObserver?.disconnect();
  headerObserver = null;
  window.removeEventListener("resize", syncHeaderHeight);
  window.removeEventListener("scroll", onScroll);
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  if (scrollFrame) {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
  }
});

function isActive(item: ModuleCapability): boolean {
  // Only the rendered destination is highlighted; disabled modules never are.
  return item.availability === "available" && props.active === item.id;
}

const icons: Record<string, Component> = {
  overview: LayoutDashboard,
  practice_settings: Settings,
  team: Users,
  services: ClipboardList,
  agenda: CalendarDays,
  patients: SquareStack,
  clinical: Activity,
  reports: Table,
  messages: MessagesSquare,
};

function closeMobile(): void {
  mobileOpen.value = false;
}

function goHome(): void {
  emit("navigate", "overview");
  closeMobile();
  closeMenu();
  scrollToTop();
}

function goTo(moduleId: string): void {
  emit("navigate", moduleId);
  closeMobile();
  closeMenu();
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
      :data-compact="compact ? 'true' : 'false'"
      class="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 transition-[min-height,padding] duration-200 ease-out motion-reduce:transition-none sm:gap-3 sm:px-7"
      :class="compact ? 'min-h-[44px] py-0' : 'min-h-[68px] py-1'"
    >
      <div class="flex min-w-0 items-center gap-2">
        <button
          type="button"
          data-testid="identity-nav-toggle"
          class="inline-flex size-11 items-center justify-center rounded-lg border border-line text-ink md:hidden"
          aria-controls="identity-sidebar"
          :aria-expanded="mobileOpen"
          aria-label="Abrir menú de navegación de la consulta"
          @click="mobileOpen = !mobileOpen"
        >
          <Menu class="size-5" aria-hidden="true" />
        </button>
        <div
          data-testid="header-brand"
          class="flex min-w-0 items-center gap-2 overflow-hidden transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none"
          :class="compact ? 'pointer-events-none max-w-0 opacity-0' : 'max-w-[420px] opacity-100'"
        >
          <LogoMark
            :logo="activePractice.logo"
            :dark-logo="activePractice.darkLogo"
            :name="activePractice.displayName"
            size="md"
            test-id="shell-logo"
          />
          <div class="min-w-0">
            <p data-testid="shell-practice-name" class="truncate text-sm font-semibold text-ink">
              {{ activePractice.displayName }}
            </p>
            <p class="truncate text-xs text-muted">Intranet de la consulta</p>
          </div>
        </div>
      </div>
      <div class="flex items-center gap-1 sm:gap-2">
        <div
          v-if="session"
          data-testid="header-role"
          class="flex overflow-hidden transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none"
          :class="compact ? 'max-w-0 opacity-0' : 'max-w-[220px] opacity-100'"
        >
          <StatusBadge :label="roleLabel" tone="info" data-testid="shell-role" />
        </div>
        <ThemeToggle compact />
        <button
          type="button"
          data-testid="scroll-top"
          class="inline-flex size-11 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:tint-primary"
          aria-label="Ir al inicio de la vista actual"
          title="Ir al inicio de la vista"
          @click="scrollToTop"
        >
          <ArrowUp class="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid="header-home"
          class="inline-flex size-11 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:tint-primary"
          aria-label="Ir al resumen de la consulta"
          title="Ir al resumen de la consulta"
          @click="goHome"
        >
          <House class="size-5" aria-hidden="true" />
        </button>
        <div ref="menuContainer" class="relative">
          <button
            ref="menuTrigger"
            type="button"
            data-testid="user-menu-trigger"
            class="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-surface text-sm text-ink hover:tint-primary"
            :class="compact ? 'w-11 justify-center px-0' : 'px-2'"
            :aria-expanded="menuOpen"
            aria-controls="identity-user-menu"
            aria-haspopup="menu"
            :aria-label="'Menú de usuario: ' + (session?.displayName ?? 'sesión')"
            @click="toggleMenu"
            @keydown="onMenuTriggerKeydown"
          >
            <span
              class="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-xs font-semibold text-[var(--ls-primary-ink)]"
              aria-hidden="true"
            >
              {{ userInitial }}
            </span>
            <span
              v-if="!compact"
              class="hidden max-w-[140px] truncate font-medium text-ink sm:inline"
            >
              {{ session?.displayName }}
            </span>
            <ChevronDown v-if="!compact" class="size-4 shrink-0 text-muted" aria-hidden="true" />
          </button>
          <div
            v-if="menuOpen"
            id="identity-user-menu"
            data-testid="user-menu-panel"
            role="menu"
            aria-label="Menú de usuario"
            class="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-line bg-surface p-3 shadow-lg"
            @keydown="onMenuKeydown"
          >
            <p data-testid="user-menu-name" class="truncate text-sm font-semibold text-ink">
              {{ session?.displayName }}
            </p>
            <p data-testid="user-menu-role" class="mt-0.5 text-xs text-primary">{{ roleLabel }}</p>
            <p class="mt-1 truncate text-xs text-muted">{{ activePractice.displayName }}</p>
            <p class="mt-2 rounded-md bg-canvas px-2 py-1 text-[11px] text-muted">
              Sesión de la consulta.
            </p>
            <button
              type="button"
              role="menuitem"
              data-testid="view-public"
              class="mt-2 inline-flex w-full items-center gap-2 rounded-lg border border-line px-2 py-2 text-left text-sm text-ink hover:tint-primary"
              @click="closeMenu(); emit('view-public')"
            >
              <House class="size-4" aria-hidden="true" />
              Ver consulta pública
            </button>
            <button
              ref="logoutButton"
              type="button"
              role="menuitem"
              data-testid="session-signout"
              class="mt-2 inline-flex w-full items-center gap-2 rounded-lg border border-line px-2 py-2 text-left text-sm text-ink hover:tint-primary"
              @click="onLogout"
            >
              <LogOut class="size-4" aria-hidden="true" />
              Cerrar sesión
            </button>
          </div>
        </div>
        <button
          type="button"
          data-testid="identity-nav-collapse"
          class="hidden size-11 items-center justify-center rounded-lg border border-line text-ink md:inline-flex"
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
        class="shrink-0 flex-col border-r border-line bg-surface md:sticky md:top-[var(--identity-header-h)] md:z-10 md:h-[calc(100dvh-var(--identity-header-h))] md:self-start md:overflow-hidden md:transition-[width] md:duration-200 md:ease-out motion-reduce:transition-none"
        :class="[
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex w-64 overflow-y-auto shadow-xl' : 'hidden md:flex',
          collapsed ? 'md:w-[76px]' : 'md:w-[248px]',
        ]"
        aria-label="Navegación de la consulta"
      >
        <div class="flex h-[68px] shrink-0 items-center justify-between gap-2 border-b border-line px-2">
          <button
            v-if="overviewItem"
            type="button"
            data-testid="nav-overview"
            :data-active="isActive(overviewItem) ? 'true' : undefined"
            :disabled="overviewItem.availability === 'unavailable'"
            :aria-current="isActive(overviewItem) ? 'page' : undefined"
            :title="overviewItem.label"
            class="nav-accent relative flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 md:min-h-10"
            :class="isActive(overviewItem) ? 'tint-primary font-semibold text-primary' : 'text-muted hover:tint-primary hover:text-ink'"
            @click="goHome"
          >
            <span
              v-if="isActive(overviewItem)"
              aria-hidden="true"
              class="absolute inset-y-1 left-0 w-0.5 rounded-full bg-brand"
            />
            <LayoutDashboard class="size-4 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate" :class="collapsed ? 'md:sr-only' : ''">
              {{ overviewItem.label }}
            </span>
          </button>
          <button
            type="button"
            data-testid="identity-nav-close"
            class="inline-flex size-11 shrink-0 items-center justify-center rounded p-1 text-muted hover:text-ink md:hidden"
            aria-label="Cerrar menú"
            @click.stop="closeMobile"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
        </div>

        <nav class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Secciones de la consulta">
          <button
            v-for="item in secondaryNavigation"
            :key="item.id"
            type="button"
            :data-testid="'nav-' + item.id"
            :data-active="isActive(item) ? 'true' : undefined"
            :disabled="item.availability === 'unavailable'"
            :aria-current="isActive(item) ? 'page' : undefined"
            :title="item.availability === 'unavailable' ? item.label + ': próximamente' : item.label"
            class="nav-accent relative flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 md:min-h-10"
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
              Próximamente
            </span>
          </button>
        </nav>

        <div class="border-t border-line p-3">
          <p class="text-xs text-muted" :class="collapsed ? 'md:sr-only' : ''">
            Sesión de {{ session?.displayName }}
          </p>
          <p class="mt-1 text-xs text-muted" :class="collapsed ? 'md:sr-only' : ''">
            Consulta asignada: {{ activePractice.displayName }}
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
          <span class="px-1.5 py-0.5">
            <BrandMark class="text-sm" data-testid="shell-wordmark" />
          </span>
        </footer>
      </div>
    </div>
  </div>
</template>
