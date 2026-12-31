<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { Layers, Search } from "lucide-vue-next";
import AppShell from "../Layouts/AppShell.vue";
import BrandMark from "../Components/BrandMark.vue";
import ThemeToggle from "../Components/ThemeToggle.vue";
import AppButton from "../Components/AppButton.vue";
import AppField from "../Components/AppField.vue";
import AppSelect from "../Components/AppSelect.vue";
import AppChoice from "../Components/AppChoice.vue";
import AppDate from "../Components/AppDate.vue";
import FormSection from "../Components/FormSection.vue";
import FileField from "../Components/FileField.vue";
import ColorField from "../Components/ColorField.vue";
import DataTable from "../Components/DataTable.vue";
import AppCard from "../Components/AppCard.vue";
import StatusBadge from "../Components/StatusBadge.vue";
import AppTabs from "../Components/AppTabs.vue";
import AppModal from "../Components/AppModal.vue";
import AppInfoHelp from "../Components/AppInfoHelp.vue";
import AppOperationFeedback from "../Components/AppOperationFeedback.vue";
import AppAlert from "../Components/AppAlert.vue";
import AppAutocomplete from "../Components/AppAutocomplete.vue";
import AppDisclosure from "../Components/AppDisclosure.vue";
import AppMoneyField from "../Components/AppMoneyField.vue";
import WeekCalendar from "../Components/WeekCalendar.vue";
import PlanCard from "../Components/PlanCard.vue";
import MediaThumb from "../Components/MediaThumb.vue";
import Timeline from "../Components/Timeline.vue";
import CopyCode from "../Components/CopyCode.vue";
import SectionPanel from "../Components/SectionPanel.vue";
import SessionBoard from "../Components/SessionBoard.vue";
import CatalogIcon from "../Components/CatalogIcon.vue";
import { useBrand } from "../Composables/useBrand";
import { formatClp } from "../Composables/formatClp";
import { useOperationFeedback } from "../Composables/useOperationFeedback";
import {
  allSections,
  controlSections,
  groups,
  overview,
  type CatalogSection,
} from "../Data/catalog";
import type {
  PlanSummary,
  TableColumn,
  TableRow,
  TabItem,
  TimelineItem,
} from "../Types";
import { agendaEvents, formatSlotLabel, WEEKDAY_LABELS } from "../Data/agenda";

const brand = useBrand();
const brandInput = brand.input;
const brandErrors = brand.errors;
const brandPreviews = brand.previews;
const brandStatus = ref("");

function applyBrandColors(): void {
  brandStatus.value = brand.apply()
    ? "Colores institucionales aplicados con contraste derivado en ambos temas."
    : "Corrija los valores HEX antes de aplicar.";
}

function resetBrandColors(): void {
  brand.reset();
  brandStatus.value = "Valores y aplicados restaurados a los predeterminados.";
}

const form = reactive({
  patient: "",
  email: "",
  phone: "",
  password: "",
  notes: "",
  service: "",
  consent: false,
  reminders: false,
  contact: "",
  segmentedNeutral: "",
  segmentedAccepted: "accept",
  segmentedRejected: "decline",
  segmentedFocus: "",
  segmentedDisabled: "",
  segmentedError: "",
  date: "",
  time: "",
  rangeStart: "",
  rangeEnd: "",
  code: "",
  helpDuration: "60",
  helpNeighbor: false,
});

const serviceOptions = [
  { value: "kinesiologia", label: "Kinesiología" },
  { value: "masoterapia", label: "Masoterapia" },
  { value: "rehabilitacion", label: "Rehabilitación" },
];

const columns: TableColumn[] = [
  { key: "patient", label: "Paciente" },
  { key: "time", label: "Hora" },
  { key: "status", label: "Estado" },
];
const rows: TableRow[] = [
  { id: "1", patient: "Paciente sintético A", time: "09:00", status: "Confirmada" },
  { id: "2", patient: "Paciente sintético B", time: "10:30", status: "En atención" },
  { id: "3", patient: "Paciente sintético C", time: "12:00", status: "Cancelada" },
  { id: "4", patient: "Paciente sintético D", time: "15:00", status: "Confirmada" },
];

const tabs: TabItem[] = [
  { id: "summary", label: "Resumen" },
  { id: "notes", label: "Notas" },
  { id: "files", label: "Archivos" },
];
const activeTab = ref("summary");

const modalOpen = ref(false);
const modalTone = ref<"default" | "danger">("default");
const modalTitle = computed(() =>
  modalTone.value === "danger" ? "Confirmar cancelación de sesión" : "Confirmar acción",
);

function openModal(tone: "default" | "danger"): void {
  modalTone.value = tone;
  modalOpen.value = true;
}

const calendarSelected = ref<string | null>(null);
const calendarSelectedLabel = computed(() =>
  calendarSelected.value ? formatSlotLabel(calendarSelected.value) : "Ninguno",
);

const plans = ref<PlanSummary[]>([
  { id: "p1", name: "Plan lumbar", sessions: 10, progress: 40 },
  { id: "p2", name: "Rehabilitación hombro", sessions: 8, progress: 75 },
  { id: "p3", name: "Plan cervical", sessions: 6, progress: 0 },
]);
const planOrder = computed(() => plans.value.map((plan) => plan.name).join(" · "));

function movePlan(index: number, delta: number): void {
  const target = index + delta;
  if (target < 0 || target >= plans.value.length) {
    return;
  }
  const [item] = plans.value.splice(index, 1);
  if (item) {
    plans.value.splice(target, 0, item);
  }
}

const activity: TimelineItem[] = [
  {
    id: "a1",
    date: "2026-12-10 09:12",
    user: "Profesional sintético",
    action: "Sesión registrada",
    status: "Completada",
  },
  {
    id: "a2",
    date: "2026-12-10 10:05",
    user: "Administración sintética",
    action: "Cambio de agenda registrado",
    status: "Confirmado",
  },
];

const toastVisible = ref(false);
const retryState = ref<"idle" | "loading" | "done">("idle");
const {
  toast: operationToast,
  ack: operationAck,
  showToast: showOperationToast,
  showAck: showOperationAck,
  dismissToast: dismissOperationToast,
  acknowledge: acknowledgeOperation,
} = useOperationFeedback();

const autocompleteOptions = [
  { value: "ana", label: "Ana Morales" },
  { value: "bruno", label: "Bruno Díaz" },
  { value: "carla", label: "Carla Muñoz" },
  { value: "diego", label: "Diego Rojas", note: "Inactivo", disabled: true },
];
const autocompleteSelection = ref<string[]>(["ana"]);
const autocompleteDisabledSelection = ref<string[]>(["ana"]);
const autocompleteEmptySelection = ref<string[]>([]);
const disclosureField = ref("Dato conservado");
const moneyValue = ref(25000);

function retry(): void {
  retryState.value = "loading";
  window.setTimeout(() => (retryState.value = "done"), 500);
}

// Catálogo / navegación
const query = ref("");
const activeSection = ref(overview.id);
const closedGroups = reactive<Record<string, boolean>>({});

const searchResults = computed(() => {
  const term = normalize(query.value);
  if (!term) {
    return [];
  }
  return allSections.filter((section) =>
    normalize(`${section.name} ${section.description} ${section.terms}`).includes(term),
  );
});

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function anchorFor(section: CatalogSection): string {
  return section.control ? `#control-${section.control}` : `#${section.id}`;
}

function goTo(section: CatalogSection, close?: () => void): void {
  query.value = "";
  activeSection.value = section.id;
  close?.();
}

function scrollToControl(control: string): void {
  document.getElementById(`control-${control}`)?.scrollIntoView({ block: "start" });
}

function toggleGroup(tone: string): void {
  closedGroups[tone] = !closedGroups[tone];
}

function isGroupOpen(tone: string): boolean {
  return !closedGroups[tone];
}

function groupContainsCurrent(sectionGroup: { tone: string; sections: CatalogSection[] }): boolean {
  return sectionGroup.sections.some((section) => section.id === activeSection.value);
}

function onScroll(): void {
  const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-section]"));
  let current = overview.id;
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= 148) {
      current = section.dataset.section ?? current;
    }
  }
  activeSection.value = current;
}

onMounted(() => {
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
});
onBeforeUnmount(() => window.removeEventListener("scroll", onScroll));

const featured = [
  { control: "brand", title: "Identidad y color", description: "Paleta, tokens semánticos y marca institucional.", icon: "palette" as const },
  { control: "layout", title: "Layout y navegación", description: "Estructuras para escritorio, tablet y móvil.", icon: "layout" as const },
  { control: "button", title: "Botones y acciones", description: "Variantes, jerarquías y estados de interacción.", icon: "pointer" as const },
  { control: "field", title: "Campos y formularios", description: "Entradas, selectores y validación de datos.", icon: "form" as const },
  { control: "status", title: "Estados semánticos", description: "Etiquetas con significado fijo, ajenas a la marca.", icon: "status" as const },
  { control: "calendar", title: "Calendario y agenda", description: "Vista diaria, semanal y mensual de disponibilidad.", icon: "calendar" as const },
];

const remaining = computed(() =>
  controlSections.filter((section) => !featured.some((card) => card.control === section.control)),
);
</script>

<template>
  <AppShell>
    <template #brand>
      <div class="flex min-w-0 items-center gap-3">
        <span class="shrink-0 px-2 py-1">
          <BrandMark data-testid="wordmark" />
        </span>
        <span class="hidden truncate text-xs text-muted sm:inline">Master kit · catálogo de componentes</span>
      </div>
    </template>
    <template #actions>
      <ThemeToggle />
    </template>
    <template #sidebar-brand="{ collapsed }">
      <div class="flex min-w-0 items-center gap-2" :class="collapsed ? 'md:justify-center' : ''">
        <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-[var(--ls-primary-ink)]">
          <Layers class="size-4" aria-hidden="true" />
        </span>
        <span v-if="!collapsed" class="min-w-0 leading-tight">
          <span class="block truncate text-sm font-semibold text-ink">Sistema de diseño</span>
          <span class="block truncate text-[11px] text-muted">Biblioteca de componentes</span>
        </span>
      </div>
    </template>
    <template #sidebar="{ close, collapsed }">
      <div class="flex h-full flex-col">
        <div class="border-b border-line px-3 py-3">
          <label class="relative block">
            <Search class="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              v-model="query"
              data-testid="catalog-search"
              type="search"
              aria-label="Buscar componentes"
              placeholder="Buscar componentes…"
              class="w-full rounded-lg border border-line bg-canvas py-1.5 pl-8 pr-2 text-sm text-ink placeholder:text-muted focus-visible:border-[var(--ls-focus)]"
            />
          </label>
          <div v-if="query.trim()" class="mt-2 rounded-lg border border-line bg-surface p-1 shadow-sm" data-testid="catalog-results">
            <a
              v-for="result in searchResults"
              :key="result.id"
              :href="anchorFor(result)"
              class="flex min-h-9 items-center gap-2 rounded-md px-2 text-sm text-ink hover:tint-primary"
              @click="goTo(result, close)"
            >
              <CatalogIcon :name="result.icon" class="size-4 text-muted" />
              <span class="truncate">{{ result.name }}</span>
            </a>
            <p v-if="!searchResults.length" class="px-2 py-1 text-sm text-muted" role="status">Sin coincidencias.</p>
          </div>
        </div>

        <nav class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Catálogo de componentes">
          <a
            :href="anchorFor(overview)"
            class="nav-accent flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium"
            :class="activeSection === overview.id ? 'tint-primary text-primary' : 'text-muted hover:tint-primary hover:text-ink'"
            :aria-current="activeSection === overview.id ? 'page' : undefined"
            @click="goTo(overview, close)"
          >
            <CatalogIcon :name="overview.icon" class="size-4" />
            <span :class="collapsed ? 'md:sr-only' : ''">Vista general</span>
          </a>

          <section
            v-for="group in groups"
            :key="group.tone"
            class="nav-accent pt-1"
            :data-tone="group.tone"
          >
            <h2>
              <button
                type="button"
                class="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-[11px] font-bold uppercase tracking-[.09em]"
                :class="groupContainsCurrent(group) && !isGroupOpen(group.tone) ? 'tint-primary text-primary' : 'text-muted hover:tint-primary'"
                :aria-expanded="isGroupOpen(group.tone)"
                :aria-controls="'nav-group-' + group.tone"
                @click="toggleGroup(group.tone)"
              >
                <span class="size-2 shrink-0 rounded-full bg-[var(--nav-mark)]" aria-hidden="true" />
                <span class="flex-1" :class="collapsed ? 'md:sr-only' : ''">{{ group.name }}</span>
                <span class="text-[10px]" :class="isGroupOpen(group.tone) ? 'rotate-90' : ''" aria-hidden="true">›</span>
              </button>
            </h2>
            <ul v-show="isGroupOpen(group.tone)" :id="'nav-group-' + group.tone" class="ml-2 space-y-0.5 border-l border-[var(--nav-line)] pl-1">
              <li v-for="section in group.sections" :key="section.id">
                <a
                  :href="anchorFor(section)"
                  class="flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm"
                  :class="activeSection === section.id ? 'tint-primary font-semibold text-primary' : 'text-muted hover:tint-primary hover:text-ink'"
                  :aria-current="activeSection === section.id ? 'page' : undefined"
                  @click="goTo(section, close)"
                >
                  <CatalogIcon :name="section.icon" class="size-4 shrink-0" />
                  <span class="truncate" :class="collapsed ? 'md:sr-only' : ''">{{ section.name }}</span>
                </a>
              </li>
            </ul>
          </section>
        </nav>
      </div>
    </template>

    <div class="space-y-6">
      <section id="overview" data-section="overview" class="space-y-6">
        <div class="relative isolate overflow-hidden rounded-2xl border border-line bg-surface">
          <div class="absolute inset-0 -z-10 bg-[linear-gradient(120deg,var(--ls-primary-soft),transparent_60%)]" aria-hidden="true" />
          <svg aria-hidden="true" viewBox="0 0 580 280" preserveAspectRatio="xMaxYMid slice" class="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-3/5 text-primary opacity-20 max-sm:hidden">
            <g fill="none" stroke="currentColor" stroke-width=".8">
              <path v-for="row in 12" :key="row" :d="`M0 ${180 + row * 8} C 130 ${240 + row * 5}, 220 ${232 - row * 3}, 300 ${150 + row * 6} S 455 ${10 + row * 12}, 590 ${80 + row * 5}`" :opacity="0.2 + row * 0.02" />
            </g>
            <g fill="currentColor" opacity=".5">
              <circle v-for="i in 120" :key="i" :cx="6 + (i % 24) * 24" :cy="18 + Math.floor(i / 24) * 26" :r="i % 11 === 0 ? 1.6 : 0.9" />
            </g>
          </svg>
          <div class="px-6 py-8 sm:px-9 sm:py-9">
            <span class="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[.09em] text-primary">
              <Layers class="size-3.5" aria-hidden="true" /> Biblioteca de interfaz
              <span class="rounded-full tint-primary px-1.5 py-0.5 tracking-normal normal-case">v1.0</span>
            </span>
            <h1 id="gallery-title" data-testid="gallery-title" class="mt-4 max-w-2xl text-3xl font-bold tracking-tight text-ink sm:text-4xl">Master kit LogSalud</h1>
            <p class="mt-3 max-w-2xl text-sm leading-6 text-muted">
              Catálogo de controles reutilizables, estados y temas claro/oscuro con datos sintéticos. Sin flujos de producto, backend real ni datos clínicos.
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-[var(--ls-primary-ink)]" @click="scrollToControl('brand')">
                Explorar componentes
              </button>
              <button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink" @click="scrollToControl('calendar')">
                Ver agenda
              </button>
            </div>
            <dl class="mt-6 grid max-w-lg grid-cols-3 gap-3 text-sm">
              <div><dt class="text-xs text-muted">Controles</dt><dd class="text-xl font-semibold text-ink">22</dd></div>
              <div><dt class="text-xs text-muted">Temas</dt><dd class="text-xl font-semibold text-ink">2</dd></div>
              <div><dt class="text-xs text-muted">Grupos</dt><dd class="text-xl font-semibold text-ink">3</dd></div>
            </dl>
          </div>
        </div>

        <div>
          <div class="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p class="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.13em] text-primary"><span class="h-0.5 w-4 rounded bg-primary" aria-hidden="true" /> Catálogo interactivo</p>
              <h2 class="mt-1 text-2xl font-bold tracking-tight text-ink">Explora la biblioteca</h2>
              <p class="mt-1 text-sm text-muted">Una referencia práctica para diseñar y construir con LogSalud.</p>
            </div>
            <span class="rounded-full border border-line tint-secondary px-3 py-1 text-xs font-medium text-secondary">22 familias de componentes</span>
          </div>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <button
              v-for="card in featured"
              :key="card.control"
              type="button"
              class="group flex flex-col rounded-xl border border-line bg-surface p-4 text-left shadow-sm hover:border-[var(--ls-focus)] hover:shadow-md"
              @click="scrollToControl(card.control)"
            >
              <div class="flex items-center justify-between">
                <span class="grid size-9 place-items-center rounded-lg tint-primary text-primary">
                  <CatalogIcon :name="card.icon" class="size-4" />
                </span>
                <span class="text-muted group-hover:text-primary" aria-hidden="true">↗</span>
              </div>
              <h3 class="mt-3 text-base font-semibold tracking-tight text-ink">{{ card.title }}</h3>
              <p class="mt-0.5 flex-1 text-sm text-muted">{{ card.description }}</p>
            </button>
          </div>

          <div class="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <button
              v-for="section in remaining"
              :key="section.id"
              type="button"
              class="flex min-h-10 items-center gap-2 rounded-lg px-2 text-left text-sm font-medium text-primary hover:tint-primary"
              @click="scrollToControl(section.control ?? section.id)"
            >
              <CatalogIcon :name="section.icon" class="size-4" />
              <span class="truncate">{{ section.name }}</span>
              <span class="ml-auto" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>

      <SectionPanel id="brand" control="brand" title="Identidad y color" description="Paleta semántica, marca institucional y proporciones del logo." tone="primary" icon-name="palette">
        <AppCard title="Wordmark LogSalud" caption="Cabin Medium 500, minúsculas, sin icono; soporte neutro cuando el contraste lo requiere.">
          <div class="flex flex-wrap items-center gap-6">
            <span class="rounded-md bg-surface px-3 py-2"><BrandMark class="text-3xl" data-testid="wordmark-surface" /></span>
            <span class="rounded-md bg-canvas px-3 py-2"><BrandMark class="text-xl" data-testid="wordmark-canvas" /></span>
            <BrandMark class="text-base" data-testid="wordmark-plain" />
          </div>
        </AppCard>
        <AppCard title="Logo de la consulta" caption="Proporciones permitidas sin recorte ni deformación; caja de referencia 180×72 px.">
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <div class="flex aspect-[5/2] items-center justify-center rounded-lg border border-dashed border-line tint-primary text-xs font-medium text-primary">
                Logo 5:2
              </div>
              <p class="mt-1 text-xs text-muted">Horizontal recomendado · 1000×400 px</p>
            </div>
            <div>
              <div class="flex aspect-square items-center justify-center rounded-lg border border-dashed border-line tint-primary text-xs font-medium text-primary">
                Logo 1:1
              </div>
              <p class="mt-1 text-xs text-muted">Cuadrado · sin deformar</p>
            </div>
            <div>
              <div class="flex aspect-[2/3] items-center justify-center rounded-lg border border-dashed border-line tint-primary text-xs font-medium text-primary">
                Logo 2:3
              </div>
              <p class="mt-1 text-xs text-muted">Vertical · contain proporcional</p>
            </div>
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="typography" title="Tipografía" description="Escala tipográfica, pesos y ritmo de espaciado de Inter." tone="primary" icon-name="type">
        <div class="grid gap-3 lg:grid-cols-2">
          <AppCard title="Escala tipográfica" caption="Inter para la interfaz; Cabin Medium 500 solo para el wordmark.">
            <div class="divide-y divide-line">
              <div v-for="row in [['Título de página', '32 px · 700', 'text-3xl font-bold tracking-tight'], ['Título de sección', '24 px · 700', 'text-2xl font-bold tracking-tight'], ['Título de tarjeta', '18 px · 600', 'text-lg font-semibold'], ['Texto de lectura', '16 px · 400', 'text-base'], ['Texto de interfaz', '14 px · 400', 'text-sm']]" :key="row[0]" class="grid gap-0.5 py-2">
                <span :class="row[2]">{{ row[0] }}</span>
                <span class="text-xs text-muted">{{ row[1] }}</span>
              </div>
            </div>
          </AppCard>
          <AppCard title="Espaciado y ritmo" caption="Unidad base de 4 px; incrementos de 8, 12, 16, 24 y 32 px.">
            <div class="grid gap-3">
              <div v-for="n in [4, 8, 12, 16, 24, 32]" :key="n" class="flex items-center gap-4">
                <span class="w-12 tabular-nums text-xs text-muted">{{ n }} px</span>
                <span class="rounded-sm bg-brand" :style="{ width: n * 4 + 'px', height: '12px' }" />
              </div>
            </div>
          </AppCard>
        </div>
      </SectionPanel>

      <SectionPanel id="layout" control="layout" title="Layout y navegación" description="Estructuras adaptables, encabezado y navegación móvil." tone="primary" icon-name="layout">
        <AppCard title="Contenedor de aplicación" caption="Navegación plegable en escritorio y menú móvil accesible; contenido público sin sidebar." accent="primary">
          <div class="grid gap-2 sm:grid-cols-[140px_1fr]">
            <div class="rounded-lg border border-line tint-primary p-2 text-xs text-primary">Navegación</div>
            <div class="rounded-lg border border-line bg-canvas p-2 text-xs text-muted">Contenido responsive</div>
          </div>
          <p class="mt-2 text-xs text-muted">Use el botón de menú en móvil o el control de plegado en escritorio.</p>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="button" control="button" title="Botones y acciones" description="Jerarquías de acción, estados y carga." tone="secondary" icon-name="pointer">
        <AppCard>
          <div class="flex flex-wrap items-center gap-2">
            <AppButton>Primario</AppButton>
            <AppButton variant="secondary">Secundario</AppButton>
            <AppButton variant="ghost">Discreto</AppButton>
            <AppButton variant="danger">Destructivo</AppButton>
            <AppButton disabled>Deshabilitado</AppButton>
            <AppButton loading>Cargando</AppButton>
            <AppButton size="sm">Pequeño</AppButton>
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="field" control="field" title="Campos y formularios" description="Entradas, ayuda, error, solo lectura y deshabilitado." tone="secondary" icon-name="form">
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-2">
            <AppField id="field-name" v-model="form.patient" label="Nombre" placeholder="Nombre sintético" required help="Texto de ayuda" />
            <AppField id="field-email" v-model="form.email" label="Correo" type="email" placeholder="paciente@example.test" />
            <AppField id="field-password" v-model="form.password" label="Contraseña" type="password" help="Muestra u oculta el valor." />
            <AppField id="field-notes" v-model="form.notes" label="Notas" multiline placeholder="Texto largo sintético" />
            <AppField id="field-error" :model-value="''" label="RUT" error="Formato inválido (demostración)" />
            <AppField id="field-readonly" :model-value="'Valor de solo lectura'" label="Solo lectura" readonly />
            <AppField id="field-disabled" :model-value="''" label="Deshabilitado" disabled />
            <AppField id="field-phone" v-model="form.phone" label="Teléfono" type="tel" placeholder="+56 9 0000 0000" />
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="select" control="select" title="Selección" description="Lista nativa con estados vacío, carga, error y deshabilitado." tone="secondary" icon-name="select">
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-2">
            <AppSelect id="select-service" v-model="form.service" label="Servicio" :options="serviceOptions" required help="Teclado nativo disponible." />
            <AppSelect id="select-empty" label="Sin opciones" :options="[]" help="Estado vacío" />
            <AppSelect id="select-loading" label="Cargando" :options="serviceOptions" loading />
            <AppSelect id="select-error" label="Con error" :options="serviceOptions" error="Seleccione un servicio válido" />
            <AppSelect id="select-disabled" label="Deshabilitado" :options="serviceOptions" disabled />
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="choice" control="choice" title="Controles de selección" description="Checkbox, interruptores y botones de opción independientes." tone="secondary" icon-name="toggle">
        <AppCard>
          <div class="space-y-3">
            <AppChoice id="choice-consent" v-model="form.consent" label="Consentimiento informado" help="Voluntario y no premarcado." />
            <AppChoice id="choice-reminders" v-model="form.reminders" label="Recordatorios por correo" kind="switch" />
            <fieldset class="space-y-2">
              <legend class="text-sm text-ink">Preferencia de contacto</legend>
              <AppChoice id="choice-email" v-model="form.contact" kind="radio" name="contact" value="email" label="Correo" />
              <AppChoice id="choice-phone" v-model="form.contact" kind="radio" name="contact" value="phone" label="Teléfono" />
            </fieldset>
            <AppChoice id="choice-disabled" :model-value="false" label="Opción deshabilitada" disabled />
            <AppChoice id="choice-error" :model-value="false" label="Debe aceptar para continuar" error="Campo obligatorio (demostración)" />
            <div class="grid gap-3 border-t border-line pt-3 sm:grid-cols-2" data-testid="choice-segmented-gallery">
              <fieldset class="grid gap-1.5">
                <legend class="text-sm text-muted">Segmentado neutral</legend>
                <div class="grid grid-cols-2 gap-2">
                  <AppChoice id="choice-segmented-neutral-accept" v-model="form.segmentedNeutral" kind="radio" variant="segmented" name="segmented-neutral" value="accept" label="Acepto" />
                  <AppChoice id="choice-segmented-neutral-decline" v-model="form.segmentedNeutral" kind="radio" variant="segmented" name="segmented-neutral" value="decline" label="No acepto" />
                </div>
              </fieldset>
              <fieldset class="grid gap-1.5">
                <legend class="text-sm text-muted">Segmentado aceptado</legend>
                <div class="grid grid-cols-2 gap-2">
                  <AppChoice id="choice-segmented-accepted-accept" v-model="form.segmentedAccepted" kind="radio" variant="segmented" name="segmented-accepted" value="accept" label="Acepto" />
                  <AppChoice id="choice-segmented-accepted-decline" v-model="form.segmentedAccepted" kind="radio" variant="segmented" name="segmented-accepted" value="decline" label="No acepto" />
                </div>
              </fieldset>
              <fieldset class="grid gap-1.5">
                <legend class="text-sm text-muted">Segmentado rechazado</legend>
                <div class="grid grid-cols-2 gap-2">
                  <AppChoice id="choice-segmented-rejected-accept" v-model="form.segmentedRejected" kind="radio" variant="segmented" name="segmented-rejected" value="accept" label="Acepto" />
                  <AppChoice id="choice-segmented-rejected-decline" v-model="form.segmentedRejected" kind="radio" variant="segmented" name="segmented-rejected" value="decline" label="No acepto" />
                </div>
              </fieldset>
              <fieldset class="grid gap-1.5">
                <legend class="text-sm text-muted">Segmentado foco</legend>
                <div class="grid grid-cols-2 gap-2">
                  <AppChoice id="choice-segmented-focus-accept" v-model="form.segmentedFocus" kind="radio" variant="segmented" name="segmented-focus" value="accept" label="Acepto" />
                  <AppChoice id="choice-segmented-focus-decline" v-model="form.segmentedFocus" kind="radio" variant="segmented" name="segmented-focus" value="decline" label="No acepto" />
                </div>
              </fieldset>
              <fieldset class="grid gap-1.5">
                <legend class="text-sm text-muted">Segmentado deshabilitado</legend>
                <div class="grid grid-cols-2 gap-2">
                  <AppChoice id="choice-segmented-disabled-accept" v-model="form.segmentedDisabled" kind="radio" variant="segmented" name="segmented-disabled" value="accept" label="Acepto" disabled />
                  <AppChoice id="choice-segmented-disabled-decline" v-model="form.segmentedDisabled" kind="radio" variant="segmented" name="segmented-disabled" value="decline" label="No acepto" disabled />
                </div>
              </fieldset>
              <fieldset class="grid gap-1.5">
                <legend class="text-sm text-muted">Segmentado con error</legend>
                <div class="grid grid-cols-2 gap-2">
                  <AppChoice id="choice-segmented-error-accept" v-model="form.segmentedError" kind="radio" variant="segmented" name="segmented-error" value="accept" label="Acepto" error="Selecciona una opción" />
                  <AppChoice id="choice-segmented-error-decline" v-model="form.segmentedError" kind="radio" variant="segmented" name="segmented-error" value="decline" label="No acepto" error="Selecciona una opción" />
                </div>
              </fieldset>
            </div>
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="date_time" control="date_time" title="Fecha y hora" description="Fecha, hora, rango y estados de error." tone="secondary" icon-name="date">
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-3">
            <AppDate id="date-main" v-model="form.date" label="Fecha" />
            <AppDate id="time-main" v-model="form.time" type="time" label="Hora" />
            <AppDate id="datetime-main" v-model="form.date" type="datetime-local" label="Fecha y hora" />
            <AppDate id="range-start" v-model="form.rangeStart" label="Rango desde" min="2026-12-01" max="2026-12-31" />
            <AppDate id="range-end" v-model="form.rangeEnd" label="Rango hasta" min="2026-12-01" max="2026-12-31" />
            <AppDate id="date-error" :model-value="''" label="Fecha no disponible" error="Seleccione otro día" />
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="form_structure" control="form_structure" title="Estructura de formularios" description="Agrupación por pasos y resumen de validación." tone="secondary" icon-name="steps">
        <FormSection legend="Datos del paciente" step="Paso 1 de 2" description="Agrupación y resumen de validación.">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppField id="form-name" v-model="form.patient" label="Nombre" />
            <AppField id="form-email" v-model="form.email" label="Correo" type="email" />
          </div>
          <div class="flex justify-end gap-2">
            <AppButton variant="ghost">Cancelar</AppButton>
            <AppButton>Guardar</AppButton>
          </div>
        </FormSection>
        <FormSection legend="Resumen de validación" description="Ejemplo de errores agrupados." error="Revise los campos marcados antes de continuar.">
          <AppField id="form-rut" :model-value="''" label="RUT" error="Formato inválido" />
        </FormSection>
      </SectionPanel>

      <SectionPanel id="upload" control="upload" title="Carga de archivos" description="Validación local de imagen, vista previa y descarte." tone="secondary" icon-name="upload">
        <AppCard>
          <FileField id="upload-logo" label="Logo de la consulta" help="PNG, JPEG o WebP hasta 2 MB. Vista previa local; no se sube ningún archivo." />
        </AppCard>
      </SectionPanel>

      <SectionPanel id="color_picker" control="color_picker" title="Color institucional" description="HEX validado y contraste derivado en ambos temas." tone="secondary" icon-name="color">
        <AppCard title="Acentos dinámicos" caption="HEX validado; se derivan texto, borde, foco y foreground accesibles para cada tema.">
          <div class="grid gap-4 sm:grid-cols-2">
            <ColorField id="color-primary" v-model="brandInput.primary" label="Color primario" :error="brandErrors.primary" help="Predeterminado #396c91." />
            <ColorField id="color-secondary" v-model="brandInput.secondary" label="Color secundario" :error="brandErrors.secondary" help="Predeterminado #a94f39." />
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <AppButton size="sm" @click="applyBrandColors">Aplicar colores</AppButton>
            <AppButton size="sm" variant="ghost" @click="resetBrandColors">Restaurar predeterminados</AppButton>
            <span data-testid="brand-status" class="text-xs text-muted" role="status">{{ brandStatus }}</span>
          </div>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <div
              v-for="preview in [brandPreviews.light, brandPreviews.dark]"
              :key="preview.theme"
              :data-testid="'brand-preview-' + preview.theme"
              class="space-y-2 rounded-lg border border-line p-3"
              :style="preview.style"
            >
              <p class="text-xs font-medium text-muted">
                {{ preview.theme === "light" ? "Tema claro" : "Tema oscuro" }}
              </p>
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded px-2 py-1 text-sm" :style="{ backgroundColor: preview.tokens.brandPrimary, color: preview.tokens.primaryInk }">Acción</span>
                <span class="rounded border px-2 py-1 text-xs" :style="{ borderColor: preview.tokens.primaryLine, color: preview.tokens.primary }">Texto de acento</span>
                <span class="size-5 rounded-full border" :style="{ backgroundColor: preview.tokens.brandSecondary, borderColor: preview.tokens.secondaryLine }" aria-hidden="true" />
              </div>
              <p class="text-xs" :style="{ color: preview.tokens.muted }">
                Texto primario {{ preview.primaryContrast.toFixed(2) }}:1 · borde {{ preview.borderContrast.toFixed(2) }}:1
              </p>
            </div>
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel
        id="autocomplete_multi"
        control="autocomplete_multi"
        title="Autocompletado múltiple"
        description="Búsqueda predictiva, varias selecciones, chips removibles y teclado."
        tone="secondary"
        icon-name="select"
      >
        <AppCard title="Profesionales asignados" caption="Excluye ya seleccionados y opciones no disponibles.">
          <AppAutocomplete
            id="demo-autocomplete"
            v-model="autocompleteSelection"
            label="Profesionales"
            :options="autocompleteOptions"
            placeholder="Buscar profesional"
            help="Use flechas y Enter para seleccionar; Backspace quita el último chip."
          />
          <p data-testid="demo-autocomplete-value" class="mt-2 text-xs text-muted">
            Seleccionados: {{ autocompleteSelection.join(", ") || "ninguno" }}
          </p>
          <div class="mt-4 grid gap-3 sm:grid-cols-3">
            <AppAutocomplete
              id="demo-autocomplete-loading"
              v-model="autocompleteEmptySelection"
              label="Cargando"
              :options="autocompleteOptions"
              loading
            />
            <AppAutocomplete
              id="demo-autocomplete-error"
              v-model="autocompleteEmptySelection"
              label="Con error"
              :options="autocompleteOptions"
              error="No se pudieron cargar las opciones."
            />
            <AppAutocomplete
              id="demo-autocomplete-disabled"
              v-model="autocompleteDisabledSelection"
              label="Deshabilitado"
              :options="autocompleteOptions"
              disabled
            />
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel
        id="collapsible_section"
        control="collapsible_section"
        title="Sección plegable"
        description="Subsección inicialmente abierta con estado de formulario preservado."
        tone="secondary"
        icon-name="steps"
      >
        <AppCard title="Detalle administrativo" caption="El contenido se conserva al contraer y expandir.">
          <AppDisclosure id="demo-disclosure" title="Datos editables" description="Sección de ejemplo.">
            <AppField id="demo-disclosure-field" v-model="disclosureField" label="Nota interna" />
          </AppDisclosure>
        </AppCard>
      </SectionPanel>

      <SectionPanel
        id="money_field"
        control="money_field"
        title="Campo de dinero"
        description="Monto CLP entero con formato $, cero y validación."
        tone="secondary"
        icon-name="form"
      >
        <AppCard title="Precio final" caption="Escriba dígitos o un monto formateado.">
          <AppMoneyField id="demo-money" v-model="moneyValue" label="Monto CLP" help="Ejemplo: $25.000" />
          <p data-testid="demo-money-value" class="mt-2 text-xs text-muted">
            Valor: {{ formatClp(moneyValue) }}
          </p>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="dashboard" title="Tablero de indicadores" description="Composición representativa con métricas y progreso sintético." tone="blend" icon-name="dashboard">
        <div class="grid gap-3 sm:grid-cols-3">
          <AppCard title="Sesiones" metric="24" accent="primary" caption="Este mes" />
          <AppCard title="Pendientes" metric="3" accent="secondary" caption="Requieren confirmación" />
          <AppCard title="Completadas" metric="21" highlight caption="Tasa de 87%" />
        </div>
        <AppCard title="Ocupación de la semana" caption="Barras ilustrativas; no representan datos reales.">
          <div class="flex h-28 items-end gap-2">
            <div v-for="(value, index) in [42, 68, 55, 80, 72, 30]" :key="index" class="flex flex-1 flex-col items-center gap-1">
              <span class="w-full rounded-t bg-brand" :style="{ height: value + '%' }" />
              <span class="text-[11px] text-muted">{{ WEEKDAY_LABELS[index] }}</span>
            </div>
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="table" control="table" title="Datos e indicadores" description="Tabla con búsqueda, filtro, orden, paginación y estados." tone="blend" icon-name="table">
        <DataTable :columns="columns" :rows="rows" searchable filter-key="status" :page-size="2" />
        <div class="grid gap-3 sm:grid-cols-3">
          <DataTable :columns="columns" :rows="[]" empty-label="Sin registros" />
          <DataTable :columns="columns" :rows="[]" loading />
          <DataTable :columns="columns" :rows="[]" error="No fue posible cargar la tabla" />
        </div>
      </SectionPanel>

      <SectionPanel id="card" control="card" title="Tarjetas" description="Métricas, acentos, selección y estados vacíos." tone="blend" icon-name="card">
        <div class="grid gap-3 sm:grid-cols-3">
          <AppCard title="Sesiones" metric="24" accent="primary" caption="Este mes" />
          <AppCard title="Pendientes" metric="3" accent="secondary" />
          <AppCard title="Completadas" metric="21" highlight />
          <AppCard title="Seleccionada" metric="8" selected caption="Estado seleccionado" />
          <AppCard title="Sin datos" metric="0" caption="Estado cero" />
          <AppCard title="En pausa" metric="—" caption="Pendiente de programación" />
        </div>
      </SectionPanel>

      <SectionPanel id="status" control="status" title="Estados semánticos" description="Etiquetas con significado fijo, independientes de los colores de la marca." tone="blend" icon-name="status">
        <AppCard>
          <div class="flex flex-wrap gap-2">
            <StatusBadge label="Confirmada" tone="confirmed" />
            <StatusBadge label="Completada" tone="completed" />
            <StatusBadge label="Activo" tone="active" />
            <StatusBadge label="En atención" tone="info" />
            <StatusBadge label="Cancelada" tone="danger" />
            <StatusBadge label="No asistió" tone="warning" />
            <StatusBadge label="Pausa" tone="neutral" />
          </div>
          <p class="mt-3 text-xs text-muted">Confirmada (azul), Completada (verde) y Activo (teal) conservan su tono aunque cambie la marca de la consulta.</p>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="tabs" control="tabs" title="Pestañas" description="Navegación por teclado con relaciones ARIA." tone="blend" icon-name="tabs">
        <AppCard>
          <AppTabs v-model="activeTab" :tabs="tabs" label="Secciones de la ficha">
            <template #default="{ active }">
              <p v-if="active === 'summary'">Resumen sintético de la atención.</p>
              <p v-else-if="active === 'notes'">Notas de demostración, sin datos clínicos reales.</p>
              <p v-else>Archivos de ejemplo.</p>
            </template>
          </AppTabs>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="overlay" control="overlay" title="Navegación y diálogos" description="Diálogo modal con foco atrapado y retorno." tone="blend" icon-name="overlay">
        <AppCard>
          <div class="flex flex-wrap gap-2">
            <AppButton data-testid="modal-trigger" @click="openModal('default')">Abrir diálogo</AppButton>
            <AppButton variant="danger" @click="openModal('danger')">Abrir diálogo destructivo</AppButton>
          </div>
        </AppCard>
        <AppModal :open="modalOpen" :title="modalTitle" :tone="modalTone" description="Demostración de diálogo modal con foco atrapado, Escape y retorno de foco." @close="modalOpen = false">
          <p class="text-sm text-muted">Esta acción es ilustrativa y no modifica datos.</p>
          <template #actions>
            <AppButton variant="ghost" @click="modalOpen = false">Volver</AppButton>
            <AppButton :variant="modalTone === 'danger' ? 'danger' : 'primary'" @click="modalOpen = false">Confirmar</AppButton>
          </template>
        </AppModal>
      </SectionPanel>

      <SectionPanel id="feedback" control="feedback" title="Estados y feedback" description="Alertas, esqueleto, aviso y reintento." tone="blend" icon-name="feedback">
        <div class="grid gap-2 sm:grid-cols-2">
          <AppAlert title="Información" tone="info">Mensaje informativo sintético.</AppAlert>
          <AppAlert title="Éxito" tone="success">Operación completada.</AppAlert>
          <AppAlert title="Advertencia" tone="warning">Revise los datos ingresados.</AppAlert>
          <AppAlert title="Error" tone="danger" role="alert">No fue posible completar la acción.</AppAlert>
          <AppAlert title="Sin permiso" tone="warning" role="alert">No tiene permisos para esta sección.</AppAlert>
          <AppAlert title="Sin datos" tone="neutral">Aún no hay actividad registrada.</AppAlert>
        </div>
        <AppCard title="Estados de carga y recuperación" caption="Ejemplos aislados; no ejecutan operaciones reales.">
          <div class="space-y-2">
            <div class="h-4 w-2/3 animate-pulse rounded bg-canvas" aria-label="Esqueleto de carga" />
            <div class="flex flex-wrap items-center gap-2">
              <AppButton size="sm" @click="toastVisible = true">Mostrar aviso</AppButton>
              <AppButton size="sm" variant="ghost" :loading="retryState === 'loading'" @click="retry">Reintentar</AppButton>
              <span v-if="retryState === 'done'" class="text-xs text-[var(--color-success)]" role="status">Reintento completado.</span>
            </div>
            <AppAlert v-if="toastVisible" title="Aviso" tone="info" role="status">
              Aviso temporal ilustrativo.
              <button type="button" class="ml-2 underline" @click="toastVisible = false">Cerrar</button>
            </AppAlert>
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel
        id="operation_feedback"
        control="operation_feedback"
        title="Resultado de operaciones"
        description="Toast breve en esquina inferior para acciones directas y modal de reconocimiento con Aceptar para tareas con formulario."
        tone="blend"
        icon-name="feedback"
      >
        <AppCard title="Patrones compartidos D-089" caption="Un solo resultado por operación; sin avisos permanentes ni modales apilados.">
          <div class="flex flex-wrap gap-2">
            <AppButton
              size="sm"
              data-testid="gallery-operation-toast-trigger"
              @click="showOperationToast('Profesional reactivado.')"
            >
              Mostrar toast breve
            </AppButton>
            <AppButton
              size="sm"
              variant="secondary"
              data-testid="gallery-operation-ack-trigger"
              @click="showOperationAck({ title: 'Cambios guardados', message: 'Cambios guardados.' })"
            >
              Mostrar reconocimiento
            </AppButton>
            <AppButton
              size="sm"
              variant="danger"
              data-testid="gallery-operation-ack-danger-trigger"
              @click="showOperationAck({ title: 'No se pudo completar la acción', message: 'Revisa los datos e inténtalo nuevamente.', tone: 'danger' })"
            >
              Mostrar error con reconocimiento
            </AppButton>
          </div>
        </AppCard>
        <AppOperationFeedback
          :toast="operationToast"
          :ack="operationAck"
          @dismiss-toast="dismissOperationToast"
          @acknowledge="acknowledgeOperation"
        />
      </SectionPanel>

      <SectionPanel
        id="context_help"
        control="context_help"
        title="Ayuda contextual"
        description="Información breve y descartable junto a un ajuste, sin cambiar su valor."
        tone="blend"
        icon-name="feedback"
      >
        <AppCard title="Ajuste con explicación" caption="Pase el puntero, enfoque o pulse el icono para leer la ayuda.">
          <div class="flex flex-wrap items-start gap-x-6 gap-y-4">
            <div class="grid gap-1">
              <div class="flex items-center gap-1.5">
                <label for="demo-context-help-field" class="block text-sm font-medium text-ink">
                  Duración de ejemplo (min)
                </label>
                <AppInfoHelp
                  label="Duración de ejemplo (min)"
                  text="Tiempo reservado para cada consulta inicial. Si eliges 60 minutos, se ocupa una hora de agenda."
                />
              </div>
              <input
                id="demo-context-help-field"
                v-model="form.helpDuration"
                data-testid="demo-context-help-field"
                type="number"
                min="1"
                step="1"
                class="w-32 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
            <label class="flex items-center gap-2 text-sm text-ink">
              <input
                v-model="form.helpNeighbor"
                data-testid="demo-context-help-neighbor"
                type="checkbox"
                class="size-4 accent-[var(--ls-brand-primary)]"
              />
              Control vecino intacto
            </label>
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="portal" title="Portal del paciente" description="Composición de resumen de planes y sesiones, sin datos clínicos." tone="blend" icon-name="portal">
        <div class="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span class="inline-flex items-center gap-1 rounded-full border border-line tint-primary px-2 py-0.5 text-xs font-medium text-primary">Consulta Norte · Vista de ejemplo</span>
              <h3 class="mt-2 text-xl font-bold tracking-tight text-ink">Resumen de atención</h3>
              <p class="mt-1 text-sm text-muted">Modelo visual para el portal; sin datos de pacientes ni acciones clínicas.</p>
            </div>
            <StatusBadge label="Activo" tone="active" />
          </div>
          <div class="mt-4 grid gap-3 lg:grid-cols-2">
            <AppCard title="Plan de atención" accent="primary" caption="Estado semántico y progreso derivado.">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-semibold text-ink">Plan de movilidad · Ejemplo</p>
                <StatusBadge label="Activo" tone="active" />
              </div>
              <div class="mt-3 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow="50" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso del plan de ejemplo">
                <div class="h-full bg-brand" style="width: 50%" />
              </div>
              <p class="mt-1 text-xs text-muted">3 de 6 sesiones completadas</p>
            </AppCard>
            <AppCard title="Estados de sesión" accent="secondary" caption="El color de la consulta enmarca el resumen sin cambiar el significado.">
              <ul class="grid gap-2">
                <li class="flex items-center justify-between gap-2 rounded-lg border border-line px-2 py-2">
                  <span class="text-sm text-ink">Próxima sesión de ejemplo</span>
                  <StatusBadge label="Confirmada" tone="confirmed" />
                </li>
                <li class="flex items-center justify-between gap-2 rounded-lg border border-line px-2 py-2">
                  <span class="text-sm text-ink">Sesión de seguimiento</span>
                  <StatusBadge label="Completada" tone="completed" />
                </li>
                <li class="flex items-center justify-between gap-2 rounded-lg border border-line px-2 py-2">
                  <span class="text-sm text-ink">Sesión anterior</span>
                  <StatusBadge label="Cancelada" tone="danger" />
                </li>
              </ul>
            </AppCard>
          </div>
        </div>
      </SectionPanel>

      <SectionPanel id="calendar" control="calendar" title="Calendario y agenda" description="Vista diaria por horas, semanal y mensual expandible; disponibilidad y detalle de solo lectura." tone="blend" icon-name="calendar">
        <AppCard title="Agenda reutilizable" caption="Vistas día, semana y mes; navegación de fechas y detalle expandible. Todo sintético.">
          <WeekCalendar v-model="calendarSelected" :events="agendaEvents" />
          <p class="mt-3 text-sm text-ink" data-testid="calendar-selected">
            Seleccionado: <strong>{{ calendarSelectedLabel }}</strong>
          </p>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="plan_cards" control="plan_cards" title="Planes y sesiones" description="Tarjetas de plan con movimiento local y tablero de sesiones arrastrable entre grupos." tone="blend" icon-name="plans">
        <AppCard title="Movimiento local de planes" caption="Reordenamiento por botones o Alt+↑/↓; sin arrastre obligatorio.">
          <div class="grid gap-3 sm:grid-cols-2" data-testid="plan-list">
            <PlanCard
              v-for="(plan, index) in plans"
              :key="plan.id"
              :plan="plan"
              moveable
              :can-move-up="index > 0"
              :can-move-down="index < plans.length - 1"
              @move="movePlan(index, $event)"
            />
          </div>
          <p class="mt-2 text-xs text-muted" data-testid="plan-order">{{ planOrder }}</p>
        </AppCard>
        <AppCard title="Sesiones arrastrables" caption="Arrastra desde el asa dentro o entre grupos y sin asignar. Alternativa por menú y teclado.">
          <SessionBoard />
        </AppCard>
      </SectionPanel>

      <SectionPanel id="media" control="media" title="Archivos y adjuntos" description="Miniaturas, documentos y estados de carga." tone="blend" icon-name="media">
        <AppCard>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MediaThumb name="estudio.png" kind="image" />
            <MediaThumb name="informe.pdf" kind="document" shared />
            <MediaThumb name="cargando.png" kind="image" state="loading" />
            <MediaThumb name="error.pdf" kind="document" state="error" />
          </div>
        </AppCard>
      </SectionPanel>

      <SectionPanel id="timeline" control="timeline" title="Actividad" description="Línea de tiempo de registros sintéticos." tone="blend" icon-name="timeline">
        <AppCard>
          <Timeline :items="activity" />
        </AppCard>
      </SectionPanel>

      <SectionPanel id="link_code" control="link_code" title="Enlace y código" description="Copiar enlace y estados de verificación." tone="blend" icon-name="link">
        <AppCard>
          <div class="space-y-4">
            <CopyCode label="Enlace de invitación" value="https://example.test/invitacion/demo" />
            <div class="grid gap-4 sm:grid-cols-2">
              <AppField id="code-incomplete" v-model="form.code" label="Código incompleto" placeholder="000000" error="El código debe tener 6 dígitos" />
              <AppField id="code-valid" :model-value="'482913'" label="Código válido (ilustrativo)" help="No verifica servicios reales." />
              <AppField id="code-expired" :model-value="'111111'" label="Código expirado" error="Solicite un nuevo código" />
              <div class="space-y-2">
                <p class="text-sm font-medium text-ink">Reenvío</p>
                <AppButton disabled>Reenviar código</AppButton>
                <p class="text-xs text-muted">Deshabilitado durante la espera ilustrativa.</p>
              </div>
            </div>
          </div>
        </AppCard>
      </SectionPanel>
    </div>

    <template #footer>
      <span>Servicio implementado por </span>
      <span class="px-1.5 py-0.5"><BrandMark class="text-sm" /></span>
    </template>
  </AppShell>
</template>
