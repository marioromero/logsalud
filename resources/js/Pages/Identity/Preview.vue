<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ShieldAlert, Stethoscope } from "lucide-vue-next";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import TeamPanel from "../../Features/Catalog/TeamPanel.vue";
import ServicesPanel from "../../Features/Catalog/ServicesPanel.vue";
import { deriveBrand } from "../../Composables/useBrand";
import { useTheme } from "../../Composables/useTheme";
import IdentityShell from "../../Features/Identity/IdentityShell.vue";
import FirstRunSetup from "../../Features/Identity/FirstRunSetup.vue";
import IdentitySettingsForm from "../../Features/Identity/IdentitySettingsForm.vue";
import PracticeLanding from "../../Features/Identity/PracticeLanding.vue";
import PreviewToolbar from "../../Features/Identity/PreviewToolbar.vue";
import SignInPanel from "../../Features/Identity/SignInPanel.vue";
import { forcedAdapterResult } from "../../Features/Identity/adapters";
import { brandStyle } from "../../Features/Identity/brandStyle";
import { useIdentityPreview } from "../../Features/Identity/useIdentityPreview";
import type { ForcedState, ModuleId } from "../../Features/Shared/identity";

const preview = useIdentityPreview();
const {
  session,
  activePractice,
  navigation,
  roleLabel,
  mode,
  forcedState,
  attemptModule,
} = preview;

const { theme } = useTheme();

function entryView(): ModuleId {
  if (!session.value || activePractice.value.setupComplete) {
    return "overview";
  }
  return attemptModule("practice_settings").status === "valid" ? "practice_settings" : "overview";
}

const view = ref<ModuleId>(entryView());
const setupFlow = ref(view.value === "practice_settings" && !activePractice.value.setupComplete);
const deniedMessage = ref("");
const simulationNotice = ref("");
const brandOverride = ref<{ primary: string; secondary: string } | null>(null);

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

const catalogView = computed(() => view.value === "team" || view.value === "services");
const catalogForcedState = computed<ForcedState>(() => forcedState.value as ForcedState);

const unavailableModules = computed(() =>
  navigation.value.filter((module) => module.availability === "unavailable"),
);

watch(session, () => {
  view.value = entryView();
  setupFlow.value = view.value === "practice_settings" && !activePractice.value.setupComplete;
  deniedMessage.value = "";
  simulationNotice.value = "";
  brandOverride.value = null;
});

function navigate(moduleId: string): void {
  const target = moduleId as ModuleId;
  const result = attemptModule(target);
  if (result.status === "valid") {
    view.value = target;
    setupFlow.value = target === "practice_settings" && !activePractice.value.setupComplete;
    deniedMessage.value = "";
    simulationNotice.value = "";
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
    simulationNotice.value = `Permitido para su rol: ${result.data.label}. La vista sigue siendo sintética.`;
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
  <div data-testid="preview-root" class="min-h-dvh bg-canvas text-ink" :style="rootStyle">
    <a
      href="#preview-content"
      data-testid="skip-link"
      class="sr-only z-50 rounded bg-surface p-3 focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      @click.prevent="focusContent()"
    >
      Saltar al contenido
    </a>

    <PreviewToolbar />

    <div id="preview-content" tabindex="-1" class="outline-none">
      <PracticeLanding v-if="mode === 'public'" />

      <SignInPanel v-else-if="!session" />

      <IdentityShell v-else :active="view" @navigate="navigate">
        <section v-if="adapterState && !catalogView" data-testid="adapter-state" class="space-y-3">
          <div v-if="adapterState.status === 'loading'" data-testid="adapter-loading" role="status" class="space-y-3">
            <p class="text-sm text-muted">Cargando identidad sintética…</p>
            <div class="h-20 animate-pulse rounded-xl bg-surface" />
            <div class="h-20 animate-pulse rounded-xl bg-surface" />
          </div>
          <template v-else>
            <AppAlert
              v-if="adapterState.status === 'error'"
              data-testid="adapter-error"
              title="Error del adaptador sintético"
              tone="danger"
              role="alert"
            >
              {{ adapterMessage }}
            </AppAlert>
            <AppAlert
              v-else
              data-testid="adapter-forbidden"
              title="Permiso denegado por el adaptador"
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
          <p class="text-xs text-muted">
            La denegación proviene del adaptador tipado; no se ejecutó ninguna acción ni se mostró
            un éxito ficticio.
          </p>
          <AppButton data-testid="denied-back" variant="secondary" @click="deniedMessage = ''; view = 'overview'">
            Volver al resumen
          </AppButton>
        </section>

        <section v-else-if="view === 'overview'" data-testid="overview-panel" class="space-y-4">
          <header class="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p class="text-xs font-semibold uppercase tracking-wide text-primary">Intranet sintética</p>
              <h1 class="mt-1 text-2xl font-bold tracking-tight text-ink">Resumen de la práctica</h1>
              <p class="mt-1 text-sm text-muted">
                {{ activePractice.displayName }} · sesión de {{ session?.displayName }}
              </p>
            </div>
            <StatusBadge :label="roleLabel" tone="info" />
          </header>

          <div class="grid gap-3 sm:grid-cols-3">
            <AppCard title="Práctica" accent="primary" :caption="activePractice.plan">
              <p class="text-sm font-medium text-ink">{{ activePractice.displayName }}</p>
              <p class="mt-1 text-xs text-muted">Aprovisionada: {{ activePractice.provisionedOn }}</p>
            </AppCard>
            <AppCard title="Identidad" :accent="activePractice.setupComplete ? 'secondary' : 'none'">
              <p class="text-sm text-ink">
                {{ activePractice.setupComplete ? "Configuración inicial completada" : "Configuración inicial pendiente" }}
              </p>
              <p class="mt-1 text-xs text-muted">
                {{ activePractice.setupComplete ? "Nombre, contacto, logo y colores sintéticos." : "Solo el rol administrativo puede completarla." }}
              </p>
            </AppCard>
            <AppCard title="Sesión" caption="Expiración simulada">
              <p class="text-sm text-ink">{{ activePractice.email }}</p>
              <p class="mt-1 text-xs text-muted">{{ activePractice.phone }}</p>
            </AppCard>
          </div>

          <AppCard
            title="Simulaciones de acceso"
            caption="Las decisiones provienen de un único adaptador tipado; no representan seguridad real."
          >
            <div class="flex flex-wrap gap-2">
              <AppButton variant="secondary" data-testid="attempt-clinical" @click="runSimulation('clinical')">
                <Stethoscope class="size-4" aria-hidden="true" />
                Intentar área clínica
              </AppButton>
              <AppButton variant="secondary" data-testid="attempt-settings" @click="runSimulation('practice_settings')">
                Intentar ajustes de práctica
              </AppButton>
              <AppButton variant="secondary" data-testid="attempt-cross-practice" @click="simulateCrossPractice">
                <ShieldAlert class="size-4" aria-hidden="true" />
                Intentar otra práctica
              </AppButton>
            </div>
            <AppAlert v-if="simulationNotice" data-testid="access-allowed" title="Acción permitida" tone="info" class="mt-3">
              {{ simulationNotice }}
            </AppAlert>
            <p class="mt-3 text-xs text-muted">
              Las acciones denegadas se muestran como error explícito, nunca como éxito ficticio.
            </p>
          </AppCard>

          <AppCard
            title="Módulos futuros"
            caption="Destinos aprobados para V1 aún no implementados en esta vista previa."
            data-testid="future-modules-card"
          >
            <div v-if="unavailableModules.length" class="flex flex-wrap gap-2">
              <span
                v-for="module in unavailableModules"
                :key="module.id"
                class="inline-flex items-center gap-2 rounded-lg border border-line px-2 py-1 text-xs text-muted"
              >
                {{ module.label }}
                <StatusBadge label="No implementado en este preview" tone="neutral" />
              </span>
            </div>
            <p v-else class="text-xs text-muted">Su rol no tiene módulos futuros visibles.</p>
            <p class="mt-2 text-xs text-muted">
              Finanzas y herramientas de plataforma no forman parte de esta vista y no aparecen en
              la navegación.
            </p>
          </AppCard>
        </section>

        <section v-else-if="view === 'practice_settings'" data-testid="practice-settings-panel" class="space-y-4">
          <FirstRunSetup
            v-if="setupFlow"
            :practice="activePractice"
            @preview="onBrandPreview"
            @done="finishSetup"
          />
          <template v-else>
            <header>
              <p class="text-xs font-semibold uppercase tracking-wide text-primary">Administración</p>
              <h1 data-testid="settings-title" class="mt-1 text-2xl font-bold tracking-tight text-ink">
                Identidad de la práctica
              </h1>
              <p class="mt-1 text-sm text-muted">
                Edite nombre, descripción, contacto, logo y colores. Los cambios persisten solo en
                este navegador como datos sintéticos.
              </p>
            </header>
            <IdentitySettingsForm
              :practice="activePractice"
              mode="settings"
              @preview="onBrandPreview"
              @saved="onSaved"
            />
          </template>
        </section>

        <section v-else-if="view === 'team'" data-testid="team-panel" class="space-y-4">
          <header>
            <p class="text-xs font-semibold uppercase tracking-wide text-primary">Administración</p>
            <h1 class="mt-1 text-2xl font-bold tracking-tight text-ink">Equipo de la práctica</h1>
            <p class="mt-1 text-sm text-muted">
              Profesionales sintéticos de esta práctica; sin invitaciones ni cuentas reales.
            </p>
          </header>
          <TeamPanel
            :practice-id="activePractice.id"
            :forced-state="catalogForcedState"
            @retry="resetForced"
          />
        </section>

        <section v-else-if="view === 'services'" data-testid="services-panel" class="space-y-4">
          <header>
            <p class="text-xs font-semibold uppercase tracking-wide text-primary">Administración</p>
            <h1 class="mt-1 text-2xl font-bold tracking-tight text-ink">Servicios y tratamientos</h1>
            <p class="mt-1 text-sm text-muted">
              Variantes CLINIC y HOME independientes, asignaciones y cobertura sintéticas. Sin
              reserva ni agenda real en esta vista.
            </p>
          </header>
          <ServicesPanel
            :practice-id="activePractice.id"
            :forced-state="catalogForcedState"
            @retry="resetForced"
          />
        </section>

        <section v-else-if="view === 'agenda'" data-testid="agenda-panel" class="space-y-4">
          <header>
            <p class="text-xs font-semibold uppercase tracking-wide text-primary">Área profesional</p>
            <h1 class="mt-1 text-2xl font-bold tracking-tight text-ink">Mi agenda</h1>
          </header>
          <AppCard title="Agenda sintética" caption="Marcador de posición sin integración.">
            <p class="text-sm text-ink">
              No hay una agenda real conectada. Esta vista no crea horas ni confirma atenciones.
            </p>
            <p class="mt-2 text-xs text-muted">Los datos clínicos de la demostración son sintéticos.</p>
          </AppCard>
        </section>

        <section v-else-if="view === 'patients'" data-testid="patients-panel" class="space-y-4">
          <header>
            <p class="text-xs font-semibold uppercase tracking-wide text-primary">Área profesional</p>
            <h1 class="mt-1 text-2xl font-bold tracking-tight text-ink">Pacientes</h1>
          </header>
          <AppCard title="Listado no implementado" caption="Sin datos de personas reales.">
            <p class="text-sm text-ink">
              El listado de pacientes y sus fichas clínicas no están implementados en esta vista.
              No se muestran pacientes ficticios como si fueran reales.
            </p>
          </AppCard>
        </section>

        <section v-else-if="view === 'clinical'" data-testid="clinical-panel" class="space-y-4">
          <header>
            <h1 class="text-2xl font-bold tracking-tight text-ink">Área clínica</h1>
          </header>
          <AppAlert
            data-testid="clinical-placeholder"
            title="Aún no implementado en este preview"
            tone="warning"
          >
            El área clínica es un marcador de posición; no se registran atenciones ni datos de salud.
          </AppAlert>
        </section>

        <section v-else data-testid="unavailable-panel" class="space-y-4">
          <AppAlert title="Aún no implementado en este preview" tone="warning">
            Este destino no está implementado en la vista sintética.
          </AppAlert>
        </section>
      </IdentityShell>
    </div>
  </div>
</template>
