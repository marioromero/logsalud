<script setup lang="ts">
import { computed, ref } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppSelect from "../../Components/AppSelect.vue";
import { SESSION_FIXTURES } from "./adapters";
import { createMockCatalogAdapter } from "../Catalog/adapters";
import type { TreatmentInput, TreatmentVariant } from "../Shared/catalog";
import { useIdentityPreview } from "./useIdentityPreview";

const preview = useIdentityPreview();
const {
  fixtureId,
  forcedState,
  mode,
  session,
  sessionState,
  scenarioNotice,
  setMode,
  expireSession,
  activePractice,
} = preview;

const qaProbe = ref("");
const catalogAdapter = createMockCatalogAdapter();

function probeCatalogAccess(): void {
  if (!session.value) {
    qaProbe.value = "Sin sesión";
    return;
  }
  const practiceId = activePractice.value.id;
  const otherPracticeId = practiceId === "central" ? "norte" : "central";
  const ownDelete = catalogAdapter.deleteProfessional(
    session.value,
    practiceId,
    "pro-authorization-probe",
  );
  const ownRestore = catalogAdapter.restoreProfessional(
    session.value,
    practiceId,
    "pro-authorization-probe",
  );
  const crossDelete = catalogAdapter.deleteProfessional(
    session.value,
    otherPracticeId,
    "pro-authorization-probe",
  );
  const crossRestore = catalogAdapter.restoreProfessional(
    session.value,
    otherPracticeId,
    "pro-authorization-probe",
  );
  let result =
    `delete:${ownDelete.status} restore:${ownRestore.status} ` +
    `crossDelete:${crossDelete.status} crossRestore:${crossRestore.status}`;

  if (session.value.role === "administrator" || session.value.role === "dual") {
    const loaded = catalogAdapter.load(session.value, practiceId, "services");
    if (loaded.status === "valid") {
      const catalog = loaded.data;
      const deleted = catalog.professionals.find((professional) => professional.deleted);
      let target: { treatmentId: string; variant: TreatmentVariant } | null = null;
      if (deleted) {
        for (const treatment of catalog.treatments) {
          const variants: TreatmentVariant[] = ["clinic", "home"];
          for (const variant of variants) {
            const exists = catalog.assignments.some(
              (assignment) =>
                assignment.treatmentId === treatment.id &&
                assignment.professionalId === deleted.id &&
                assignment.variant === variant,
            );
            if (treatment.active && treatment[variant].enabled && !exists) {
              target = { treatmentId: treatment.id, variant };
              break;
            }
          }
          if (target) {
            break;
          }
        }
      }
      if (deleted && target) {
        const treatment = catalog.treatments.find((item) => item.id === target!.treatmentId)!;
        const existing = catalog.assignments.filter(
          (assignment) => assignment.treatmentId === treatment.id,
        );
        const input: TreatmentInput = {
          name: treatment.name,
          description: treatment.description,
          active: treatment.active,
          clinic: { ...treatment.clinic },
          home: { ...treatment.home },
          assignments: {
            clinic: existing
              .filter((assignment) => assignment.variant === "clinic")
              .map((assignment) => assignment.professionalId),
            home: existing
              .filter((assignment) => assignment.variant === "home")
              .map((assignment) => assignment.professionalId),
          },
        };
        input.assignments[target.variant] = [
          ...input.assignments[target.variant],
          deleted.id,
        ];
        const saveResult = catalogAdapter.saveTreatment(
          session.value,
          practiceId,
          input,
          treatment.id,
        );
        const after = catalogAdapter.load(session.value, practiceId, "services");
        const preserved =
          after.status === "valid" &&
          JSON.stringify(
            after.data.assignments.filter((item) => item.treatmentId === treatment.id),
          ) === JSON.stringify(existing);
        result += ` assignment:${saveResult.status} preserved:${preserved}`;
        if (saveResult.status !== "valid") {
          result += ` message:${saveResult.message}`;
        }
      } else {
        result += " assignment:no-case";
      }
    }
  }

  qaProbe.value = result;
}

const scenarioOptions = SESSION_FIXTURES.map((fixture) => ({
  value: fixture.id,
  label: fixture.label,
}));

const forcedOptions = [
  { value: "normal", label: "Normal" },
  { value: "loading", label: "Cargando" },
  { value: "error", label: "Error" },
  { value: "forbidden", label: "Permiso denegado" },
];

const sessionLabel = computed(() => {
  if (sessionState.value === "expired") {
    return "Sesión expirada";
  }
  return session.value ? `Sesión activa: ${session.value.displayName}` : "Sin sesión";
});
</script>

<template>
  <section
    data-testid="preview-toolbar"
    class="border-b-2 border-dashed border-[var(--ls-status-warning-line)] bg-[var(--ls-status-warning-soft)] px-3 py-3 text-[var(--ls-status-warning)] sm:px-7"
    aria-label="Controles de vista previa sintética"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-sm font-semibold" data-testid="preview-banner">
          Vista previa sintética · sin autenticación real
        </p>
        <p class="mt-0.5 text-xs" data-testid="preview-disclaimer">
          Demostración local: sin backend, base de datos, correo ni APIs reales. Los datos viven
          solo en este navegador y no representan seguridad real.
        </p>
        <p class="mt-0.5 text-xs" data-testid="preview-session">{{ sessionLabel }}</p>
      </div>

      <div class="flex flex-wrap items-end gap-3">
        <div class="flex rounded-lg border border-line bg-surface p-1" role="group" aria-label="Modo de vista previa">
          <AppButton
            size="sm"
            :variant="mode === 'intranet' ? 'primary' : 'ghost'"
            data-testid="mode-intranet"
            :aria-pressed="mode === 'intranet'"
            @click="setMode('intranet')"
          >
            Intranet
          </AppButton>
          <AppButton
            size="sm"
            :variant="mode === 'public' ? 'primary' : 'ghost'"
            data-testid="mode-public"
            :aria-pressed="mode === 'public'"
            @click="setMode('public')"
          >
            Práctica pública
          </AppButton>
        </div>
        <div v-if="session" class="flex flex-col items-start gap-1">
          <AppButton
            variant="ghost"
            size="sm"
            data-testid="session-expire"
            @click="expireSession"
          >
            Simular expiración
          </AppButton>
          <span class="text-[10px] uppercase tracking-wide">Acción de demostración</span>
        </div>
        <div class="flex flex-col items-start gap-1">
          <AppButton variant="ghost" size="sm" data-testid="qa-catalog-probe" @click="probeCatalogAccess">
            Probar permiso de eliminación
          </AppButton>
          <span data-testid="qa-catalog-probe-result" class="text-[10px] uppercase tracking-wide">
            {{ qaProbe || "Sin probar" }}
          </span>
        </div>
      </div>
    </div>

    <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <AppSelect
        id="preview-scenario"
        v-model="fixtureId"
        label="Escenario sintético"
        :options="scenarioOptions"
        placeholder="Elegir escenario"
        help="Precarga credenciales de demostración; no autentica solo."
      />
      <AppSelect
        id="preview-forced-state"
        v-model="forcedState"
        label="Estado del adaptador"
        :options="forcedOptions"
        help="Fuerza respuestas deterministas de carga, error o permiso."
      />
      <div class="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">
        <p class="font-medium text-ink">Credenciales sintéticas</p>
        <p data-testid="credentials-hint">
          admin/demo-admin · pro/demo-pro · dual/demo-dual · norte/demo-norte
        </p>
      </div>
      <div class="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">
        <p class="font-medium text-ink">Alcance</p>
        <p>Sin creación de prácticas, sin datos reales y sin operaciones de producción.</p>
      </div>
    </div>

    <p v-if="scenarioNotice" data-testid="scenario-notice" class="mt-2 text-xs" role="status">
      {{ scenarioNotice }}
    </p>
  </section>
</template>
