<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ShieldAlert, Stethoscope } from "lucide-vue-next";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppTabs from "../../Components/AppTabs.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import AgendaPanel from "../../Features/Agenda/AgendaPanel.vue";
import AdminAgendaPanel from "../../Features/Agenda/AdminAgendaPanel.vue";
import AdminRecycleBin from "../../Features/Catalog/AdminRecycleBin.vue";
import TeamPanel from "../../Features/Catalog/TeamPanel.vue";
import ServicesPanel from "../../Features/Catalog/ServicesPanel.vue";
import PatientsPanel from "../../Features/Patients/PatientsPanel.vue";
import ClinicalPanel from "../../Features/Clinical/ClinicalPanel.vue";
import ProgramsPanel from "../../Features/Programs/ProgramsPanel.vue";
import {
  consumeClinicalOpen,
  pendingClinicalOpen,
  type ClinicalOpenRequest,
} from "../../Features/Clinical/navigation";
import {
  consumeProgramOpen,
  pendingProgramOpen,
  type ProgramOpenRequest,
} from "../../Features/Programs/navigation";
import { deriveBrand } from "../../Composables/useBrand";
import { useTheme } from "../../Composables/useTheme";
import IdentityShell from "../../Features/Identity/IdentityShell.vue";
import FirstRunSetup from "../../Features/Identity/FirstRunSetup.vue";
import IdentitySettingsForm from "../../Features/Identity/IdentitySettingsForm.vue";
import PracticeLanding from "../../Features/Identity/PracticeLanding.vue";
import PreviewToolbar from "../../Features/Identity/PreviewToolbar.vue";
import SignInPanel from "../../Features/Identity/SignInPanel.vue";
import { forcedAdapterResult } from "../../Features/Identity/adapters";
import {
  consentRouteToken,
  invalidPublicRoute,
  manageRouteToken,
  marketingRouteToken,
  readPublicRoutes,
  reloadPublicRoutesFromLocation,
} from "../../Features/Patients/navigation";
import { brandStyle } from "../../Features/Identity/brandStyle";
import { isQaMode } from "../../Features/Identity/qa";
import { useIdentityPreview } from "../../Features/Identity/useIdentityPreview";
import type { ForcedState, ModuleId } from "../../Features/Shared/identity";
import type { TabItem } from "../../Types";

const preview = useIdentityPreview();
const {
  session,
  activePractice,
  navigation,
  roleLabel,
  mode,
  forcedState,
  attemptModule,
  setMode,
} = preview;

const qaMode = isQaMode();
const { theme } = useTheme();

readPublicRoutes();
function syncPublicRouteMode(): void {
  if (
    consentRouteToken.value ||
    marketingRouteToken.value ||
    manageRouteToken.value ||
    invalidPublicRoute.value
  ) {
    if (mode.value !== "public") {
      setMode("public");
    }
  }
}
syncPublicRouteMode();
watch(
  [consentRouteToken, marketingRouteToken, manageRouteToken, invalidPublicRoute],
  syncPublicRouteMode,
);
function handlePublicPopState(): void {
  reloadPublicRoutesFromLocation();
  syncPublicRouteMode();
}
onMounted(() => window.addEventListener("popstate", handlePublicPopState));
onBeforeUnmount(() => window.removeEventListener("popstate", handlePublicPopState));

function entryView(): ModuleId {
  if (!session.value || activePractice.value.setupComplete) {
    return "overview";
  }
  return attemptModule("practice_settings").status === "valid" ? "practice_settings" : "overview";
}

const PROGRAMS_VIEW = "programs" as ModuleId;
const view = ref<ModuleId>(entryView());
const setupFlow = ref(view.value === "practice_settings" && !activePractice.value.setupComplete);
const adminTab = ref("consulta");
const adminTabs: TabItem[] = [
  { id: "consulta", label: "Consulta" },
  { id: "agenda", label: "Agenda" },
  { id: "papelera", label: "Papelera" },
];
const deniedMessage = ref("");
const simulationNotice = ref("");
const brandOverride = ref<{ primary: string; secondary: string } | null>(null);
const clinicalContext = ref<ClinicalOpenRequest | null>(null);
const programContext = ref<ProgramOpenRequest | null>(null);

const brandTokens = computed(() =>
  deriveBrand(
    {
      primary: brandOverride.value?.primary ?? activePractice.value.primaryColor,
      secondary: brandOverride.value?.secondary ?? activePractice.value.secondaryColor,
    },
    theme.value,
  ),
);

const rootStyle = computed(() => brandStyle(brandTokens.value, theme.value));

const adapterState = computed(() => {
  const state = forcedState.value;
  if (state === "normal") {
    return null;
  }
  return forcedAdapterResult(state as Exclude<ForcedState, "normal">);
});

const adapterMessage = computed(() => {
  const state = adapterState.value;
  return state && state.status !== "valid" ? state.message : "";
});

const catalogView = computed(
  () =>
    view.value === "team" ||
    view.value === "services" ||
    view.value === "patients" ||
    view.value === "clinical" ||
    view.value === PROGRAMS_VIEW,
);
const catalogForcedState = computed<ForcedState>(() => forcedState.value as ForcedState);

const unavailableModules = computed(() =>
  navigation.value.filter((module) => module.availability === "unavailable"),
);

watch(session, () => {
  view.value = entryView();
  setupFlow.value = view.value === "practice_settings" && !activePractice.value.setupComplete;
  adminTab.value = "consulta";
  deniedMessage.value = "";
  simulationNotice.value = "";
  brandOverride.value = null;
  clinicalContext.value = null;
  programContext.value = null;
});

function openClinicalRequest(request: ClinicalOpenRequest): void {
  const result = attemptModule("clinical");
  if (result.status === "valid") {
    view.value = "clinical";
    setupFlow.value = false;
    clinicalContext.value = request;
    programContext.value = null;
    deniedMessage.value = "";
    simulationNotice.value = "";
    brandOverride.value = null;
  } else {
    deniedMessage.value = result.message;
  }
}

function openProgramRequest(request: ProgramOpenRequest): void {
  const result = attemptModule(PROGRAMS_VIEW);
  if (result.status === "valid") {
    view.value = PROGRAMS_VIEW;
    setupFlow.value = false;
    programContext.value = request;
    clinicalContext.value = null;
    deniedMessage.value = "";
    simulationNotice.value = "";
    brandOverride.value = null;
  } else {
    deniedMessage.value = result.message;
  }
}

watch(
  pendingClinicalOpen,
  (request) => {
    if (!request) {
      return;
    }
    const consumed = consumeClinicalOpen();
    if (consumed) {
      openClinicalRequest(consumed);
    }
  },
  { immediate: true },
);

watch(
  pendingProgramOpen,
  (request) => {
    if (!request) {
      return;
    }
    const consumed = consumeProgramOpen();
    if (consumed) {
      openProgramRequest(consumed);
    }
  },
  { immediate: true },
);

function navigate(moduleId: string): void {
  const target = moduleId as ModuleId;
  const result = attemptModule(target);
  if (result.status === "valid") {
    view.value = target;
    setupFlow.value = target === "practice_settings" && !activePractice.value.setupComplete;
    if (target === "practice_settings") {
      adminTab.value = "consulta";
    }
    deniedMessage.value = "";
    simulationNotice.value = "";
    clinicalContext.value = null;
    programContext.value = null;
    if (target !== "practice_settings") {
      brandOverride.value = null;
    }
  } else {
    deniedMessage.value = result.message;
  }
}

function runSimulation(module: ModuleId, targetPracticeId?: string): void {
  const result = attemptModule(module, targetPracticeId);
  if (result.status === "valid") {
    simulationNotice.value = `Permitido para su rol: ${result.data.label}.`;
    deniedMessage.value = "";
    return;
  }
  simulationNotice.value = "";
  deniedMessage.value = result.status === "loading" ? "Cargando…" : result.message;
}

function simulateCrossPractice(): void {
  const otherPractice = activePractice.value.id === "norte" ? "central" : "norte";
  runSimulation("overview", otherPractice);
}

function onBrandPreview(colors: { primary: string; secondary: string }): void {
  brandOverride.value = colors;
}

function onSaved(): void {
  brandOverride.value = null;
}

function finishSetup(): void {
  setupFlow.value = false;
  view.value = "overview";
  brandOverride.value = null;
}

function resetForced(): void {
  forcedState.value = "normal";
}

function focusContent(): void {
  document.getElementById("preview-content")?.focus();
}
</script>

<template>
  <div
    data-testid="preview-root"
    :data-qa-mode="qaMode ? 'true' : 'false'"
    class="min-h-dvh bg-canvas text-ink"
    :style="rootStyle"
  >
    <a
      href="#preview-content"
      data-testid="skip-link"
      class="sr-only z-50 rounded bg-surface p-3 focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      @click.prevent="focusContent()"
    >
      Saltar al contenido
    </a>

    <PreviewToolbar v-if="qaMode" />

    <div id="preview-content" tabindex="-1" class="outline-none">
      <PracticeLanding v-if="mode === 'public'" />

      <SignInPanel v-else-if="!session" />

      <IdentityShell
        v-else
        :active="view"
        @navigate="navigate"
        @view-public="setMode('public')"
      >
        <section v-if="adapterState && !catalogView" data-testid="adapter-state" class="space-y-3">
          <div v-if="adapterState.status === 'loading'" data-testid="adapter-loading" role="status" class="space-y-3">
            <p class="text-sm text-muted">Cargando identidad…</p>
            <div class="h-20 animate-pulse rounded-xl bg-surface" />
            <div class="h-20 animate-pulse rounded-xl bg-surface" />
          </div>
          <template v-else>
            <AppAlert
              v-if="adapterState.status === 'error'"
              data-testid="adapter-error"
              title="Error al cargar la identidad"
              tone="danger"
              role="alert"
            >
              {{ adapterMessage }}
            </AppAlert>
            <AppAlert
              v-else
              data-testid="adapter-forbidden"
              title="Permiso denegado"
              tone="warning"
              role="alert"
            >
              {{ adapterMessage }}
            </AppAlert>
            <AppButton data-testid="adapter-retry" @click="resetForced">Reintentar</AppButton>
          </template>
        </section>

        <section v-else-if="deniedMessage" data-testid="access-denied-panel" class="space-y-3">
          <AppAlert data-testid="access-denied" title="Acceso denegado" tone="danger" role="alert">
            {{ deniedMessage }}
          </AppAlert>
          <AppButton data-testid="denied-back" variant="secondary" @click="deniedMessage = ''; view = 'overview'">
            Volver al resumen
          </AppButton>
        </section>

        <section v-else-if="view === 'overview'" data-testid="overview-panel" class="space-y-4">
          <header class="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 class="text-2xl font-bold tracking-tight text-ink">Resumen de la consulta</h1>
              <p class="mt-1 text-sm text-muted">
                {{ activePractice.displayName }} · sesión de {{ session?.displayName }}
              </p>
            </div>
            <StatusBadge :label="roleLabel" tone="info" />
          </header>

          <div class="grid gap-3 sm:grid-cols-3">
            <AppCard title="Consulta" accent="primary" :caption="activePractice.plan">
              <p class="text-sm font-medium text-ink">{{ activePractice.displayName }}</p>
              <p class="mt-1 text-xs text-muted">Aprovisionada: {{ activePractice.provisionedOn }}</p>
            </AppCard>
            <AppCard title="Identidad" :accent="activePractice.setupComplete ? 'secondary' : 'none'">
              <p class="text-sm text-ink">
                {{ activePractice.setupComplete ? "Configuración inicial completada" : "Configuración inicial pendiente" }}
              </p>
              <p v-if="!activePractice.setupComplete" class="mt-1 text-xs text-muted">
                Solo el rol administrativo puede completarla.
              </p>
            </AppCard>
            <AppCard title="Sesión">
              <p class="text-sm text-ink">{{ activePractice.email }}</p>
              <p class="mt-1 text-xs text-muted">{{ activePractice.phone }}</p>
            </AppCard>
          </div>

          <AppCard v-if="qaMode" title="Simulaciones de acceso">
            <div class="flex flex-wrap gap-2">
              <AppButton variant="secondary" data-testid="attempt-clinical" @click="runSimulation('clinical')">
                <Stethoscope class="size-4" aria-hidden="true" />
                Intentar área clínica
              </AppButton>
              <AppButton variant="secondary" data-testid="attempt-settings" @click="runSimulation('practice_settings')">
                Intentar ajustes de consulta
              </AppButton>
              <AppButton variant="secondary" data-testid="attempt-cross-practice" @click="simulateCrossPractice">
                <ShieldAlert class="size-4" aria-hidden="true" />
                Intentar otra consulta
              </AppButton>
            </div>
            <AppAlert v-if="simulationNotice" data-testid="access-allowed" title="Acción permitida" tone="info" class="mt-3">
              {{ simulationNotice }}
            </AppAlert>
          </AppCard>

          <AppCard title="Próximamente" data-testid="future-modules-card">
            <div v-if="unavailableModules.length" class="flex flex-wrap gap-2">
              <span
                v-for="module in unavailableModules"
                :key="module.id"
                class="inline-flex items-center gap-2 rounded-lg border border-line px-2 py-1 text-xs text-muted"
              >
                {{ module.label }}
                <StatusBadge label="Próximamente" tone="neutral" />
              </span>
            </div>
            <p v-else class="text-xs text-muted">Sin módulos pendientes.</p>
          </AppCard>
        </section>

        <section v-else-if="view === 'practice_settings'" data-testid="practice-settings-panel" class="space-y-4">
          <header>
            <h1 data-testid="settings-title" class="text-2xl font-bold tracking-tight text-ink">
              Administrador
            </h1>
          </header>
          <AppTabs v-model="adminTab" :tabs="adminTabs" label="Secciones de administrador">
            <template #default="{ active }">
              <div v-show="active === 'consulta'" data-testid="admin-consulta-tab" class="space-y-4">
                <FirstRunSetup
                  v-if="setupFlow"
                  :practice="activePractice"
                  @preview="onBrandPreview"
                  @done="finishSetup"
                />
                <IdentitySettingsForm
                  v-else
                  :practice="activePractice"
                  mode="settings"
                  @preview="onBrandPreview"
                  @saved="onSaved"
                />
              </div>
              <div v-show="active === 'agenda'" data-testid="admin-agenda-tab" class="space-y-4">
                <AdminAgendaPanel
                  v-if="session"
                  :key="activePractice.id + '/' + session.userId"
                  :practice-id="activePractice.id"
                  :session="session"
                />
              </div>
              <div v-show="active === 'papelera'" data-testid="admin-recycle-tab" class="space-y-4">
                <AdminRecycleBin :practice-id="activePractice.id" :key="activePractice.id" />
              </div>
            </template>
          </AppTabs>
        </section>

        <section v-else-if="view === 'team'" data-testid="team-panel" class="space-y-4">
          <header>
            <h1 class="text-2xl font-bold tracking-tight text-ink">Equipo de la consulta</h1>
          </header>
          <TeamPanel
            :practice-id="activePractice.id"
            :forced-state="catalogForcedState"
            @retry="resetForced"
          />
        </section>

        <section v-else-if="view === 'services'" data-testid="services-panel" class="space-y-4">
          <header>
            <h1 class="text-2xl font-bold tracking-tight text-ink">Tratamientos</h1>
          </header>
          <ServicesPanel
            :practice-id="activePractice.id"
            :forced-state="catalogForcedState"
            @retry="resetForced"
          />
        </section>

        <section v-else-if="view === 'agenda'" data-testid="agenda-panel" class="space-y-4">
          <AgendaPanel
            v-if="session"
            :key="activePractice.id + '/' + session.userId"
            :practice-id="activePractice.id"
            :session="session"
          />
        </section>

        <section v-else-if="view === 'patients'" data-testid="patients-panel" class="space-y-4">
          <header>
            <h1 class="text-2xl font-bold tracking-tight text-ink">Pacientes</h1>
          </header>
          <PatientsPanel
            :practice-id="activePractice.id"
            :forced-state="catalogForcedState"
            @retry="resetForced"
          />
        </section>

        <section v-else-if="view === 'clinical'" data-testid="clinical-panel" class="space-y-4">
          <header>
            <h1 class="text-2xl font-bold tracking-tight text-ink">Atenciones clínicas</h1>
          </header>
          <ClinicalPanel
            :practice-id="activePractice.id"
            :forced-state="catalogForcedState"
            :initial-context="clinicalContext"
            @retry="resetForced"
          />
        </section>

        <section v-else-if="view === PROGRAMS_VIEW" data-testid="programs-panel" class="space-y-4">
          <header>
            <h1 class="text-2xl font-bold tracking-tight text-ink">Programas</h1>
          </header>
          <ProgramsPanel
            :practice-id="activePractice.id"
            :forced-state="catalogForcedState"
            :initial-context="programContext"
            @retry="resetForced"
          />
        </section>

        <section v-else data-testid="unavailable-panel" class="space-y-4">
          <AppAlert title="Próximamente" tone="warning">
            Este destino estará disponible próximamente.
          </AppAlert>
        </section>
      </IdentityShell>
    </div>
  </div>
</template>
