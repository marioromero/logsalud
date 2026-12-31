<script setup lang="ts">
import { computed, ref } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppSelect from "../../Components/AppSelect.vue";
import { SESSION_FIXTURES } from "./adapters";
import { createMockCatalogAdapter } from "../Catalog/adapters";
import { readCatalogState } from "../Catalog/storage";
import { createMockAgendaAdapter } from "../Agenda/appointments";
import { ownProfile } from "../Agenda/blocks";
import { isEligible, TREATMENT_VARIANTS, type TreatmentVariant } from "../Shared/catalog";
import type { TreatmentInput } from "../Shared/catalog";
import type { BookingInput } from "../Shared/agenda";
import { dateKey } from "../../Data/agenda";
import { useIdentityPreview } from "./useIdentityPreview";
import {
  syntheticBookingEmails,
  type SyntheticBookingEmail,
} from "../Agenda/bookingNotifications";
import { openConsentRoute, openManageRoute } from "../Patients/navigation";
import {
  syntheticConsentEmails,
  type SyntheticConsentEmail,
} from "../Patients/consentNotifications";
import {
  activateAccessEmail,
  expirePatientSession,
  patientSession as patientAccessSession,
  pendingAccessAction,
  syntheticAccessEmails,
  type SyntheticAccessEmail,
} from "../Patients/patientAccess";

const preview = useIdentityPreview();
const {
  fixtureId,
  forcedState,
  mode,
  session,
  staffName,
  sessionState,
  scenarioNotice,
  setMode,
  expireSession,
  activePractice,
} = preview;

const qaProbe = ref("");
const bookingProbe = ref("");
const catalogAdapter = createMockCatalogAdapter();
const agendaAdapter = createMockAgendaAdapter();

function bookingProbeInput(
  practiceId: string,
  professionalId: string,
  treatmentId: string,
  variant: TreatmentVariant,
  date: string,
): BookingInput {
  const catalog = readCatalogState(practiceId);
  return {
    treatmentId,
    items: [{ treatmentId, agreedPriceClp: 1 }],
    variant,
    professionalId,
    date,
    start: "09:00",
    sectorId: variant === "home" ? catalog.homeCoverage.sectors[0]?.id ?? "" : "",
    address: variant === "home" ? "Av. Prueba 123" : "",
    coverageConfirmed: true,
    patient: {
      givenName: "Prueba",
      rut: "12.345.678-5",
      email: "prueba@demo.test",
      phone: "+56 9 4444 0000",
    },
  };
}

function probeBookingPriceOverride(): void {
  if (!session.value) {
    bookingProbe.value = "Sin sesión";
    return;
  }
  const practiceId = activePractice.value.id;
  const catalog = readCatalogState(practiceId);
  const now = new Date();
  const tomorrow = new Date(`${dateKey(now)}T12:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const date = dateKey(tomorrow);
  const activeProfessionals = catalog.professionals.filter((person) => person.active && !person.deleted);
  let publicChoice: { treatmentId: string; professionalId: string; variant: TreatmentVariant } | null = null;
  for (const treatment of catalog.treatments) {
    for (const variant of TREATMENT_VARIANTS) {
      const person = activeProfessionals.find((candidate) =>
        isEligible(catalog, treatment.id, candidate.id, variant),
      );
      if (person) {
        publicChoice = { treatmentId: treatment.id, professionalId: person.id, variant };
        break;
      }
    }
    if (publicChoice) {
      break;
    }
  }
  const publicStatus = publicChoice
    ? (() => {
        const result = agendaAdapter.book(
          practiceId,
          bookingProbeInput(practiceId, publicChoice.professionalId, publicChoice.treatmentId, publicChoice.variant, date),
          now,
        );
        return result.status === "valid" ? "permitido" : "denegado";
      })()
    : "sin caso";
  let staffStatus = "no aplica";
  if (session.value.role === "professional") {
    const own = ownProfile(session.value);
    let staffChoice: { treatmentId: string; variant: TreatmentVariant } | null = null;
    if (own) {
      for (const treatment of catalog.treatments) {
        for (const variant of TREATMENT_VARIANTS) {
          if (isEligible(catalog, treatment.id, own, variant)) {
            staffChoice = { treatmentId: treatment.id, variant };
            break;
          }
        }
        if (staffChoice) {
          break;
        }
      }
    }
    staffStatus = staffChoice
      ? (() => {
          const result = agendaAdapter.bookAsStaff(
            session.value!,
            practiceId,
            bookingProbeInput(practiceId, own!, staffChoice.treatmentId, staffChoice.variant, date),
            now,
          );
          return result.status === "valid" ? "permitido" : "denegado";
        })()
      : "sin caso";
  }
  bookingProbe.value = `Público: ${publicStatus} · Profesional: ${staffStatus}`;
}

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
  const accessLabel = (status: string) => (status === "valid" ? "permitido" : "denegado");
  let result =
    `Eliminar: ${accessLabel(ownDelete.status)} · Restaurar: ${accessLabel(ownRestore.status)} · ` +
    `Otra consulta eliminar: ${accessLabel(crossDelete.status)} · Otra consulta restaurar: ${accessLabel(crossRestore.status)}`;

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
        result +=
          ` · Asignación: ${saveResult.status === "valid" ? "permitida" : "rechazada"}` +
          ` · Histórica conservada: ${preserved ? "sí" : "no"}`;
        if (saveResult.status !== "valid") {
          result += ` (${saveResult.message})`;
        }
      } else {
        result += " · Sin caso de asignación";
      }
    }
  }

  qaProbe.value = result;
}

function openSyntheticManagementLink(email: SyntheticBookingEmail): void {
  if (email.status !== "sent") {
    return;
  }
  setMode("public");
  openManageRoute(email.token);
}

function openSyntheticAccessLink(email: SyntheticAccessEmail): void {
  setMode("public");
  const result = activateAccessEmail(email.id);
  pendingAccessAction.value =
    result.status === "valid" ? result.data : { kind: "invalid" };
}

function openSyntheticConsentLink(email: SyntheticConsentEmail): void {
  if (email.status !== "sent") {
    return;
  }
  setMode("public");
  openConsentRoute(email.token);
}

function maskedEmail(value: string): string {
  const [local, domain] = value.split("@");
  if (!domain) {
    return value;
  }
  const visible = local && local.length > 1 ? local.slice(0, 1) : "";
  return `${visible}***@${domain}`;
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
  return session.value ? `Sesión activa: ${staffName.value}` : "Sin sesión";
});
</script>

<template>
  <section
    data-testid="preview-toolbar"
    class="border-b-2 border-dashed border-[var(--ls-status-warning-line)] bg-[var(--ls-status-warning-soft)] px-3 py-3 text-[var(--ls-status-warning)] sm:px-7"
    aria-label="Controles de prueba"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-sm font-semibold" data-testid="preview-banner">
          Entorno de prueba · sin autenticación real
        </p>
        <p class="mt-0.5 text-xs" data-testid="preview-disclaimer">
          Datos locales; sin backend ni servicios reales.
        </p>
        <p class="mt-0.5 text-xs" data-testid="preview-session">{{ sessionLabel }}</p>
        <p
          v-if="patientAccessSession"
          class="mt-0.5 text-xs"
          data-testid="preview-patient-session"
        >
          Sesión de paciente: {{ maskedEmail(patientAccessSession.email) }} · solo reserva
        </p>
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
            Consulta pública
          </AppButton>
        </div>
        <AppButton
          v-if="session"
          variant="ghost"
          size="sm"
          data-testid="session-expire"
          @click="expireSession"
        >
          Simular expiración
        </AppButton>
        <AppButton
          v-if="patientAccessSession"
          variant="ghost"
          size="sm"
          data-testid="patient-session-expire"
          @click="expirePatientSession"
        >
          Simular expiración de paciente
        </AppButton>
        <div class="flex flex-col items-start gap-1">
          <AppButton variant="ghost" size="sm" data-testid="qa-catalog-probe" @click="probeCatalogAccess">
            Probar permiso de eliminación
          </AppButton>
          <span data-testid="qa-catalog-probe-result" class="text-[10px] uppercase tracking-wide">
            {{ qaProbe || "Sin probar" }}
          </span>
        </div>
        <div class="flex flex-col items-start gap-1">
          <AppButton variant="ghost" size="sm" data-testid="qa-booking-price-probe" @click="probeBookingPriceOverride">
            Probar precio acordado (QA)
          </AppButton>
          <span data-testid="qa-booking-price-probe-result" class="text-[10px] uppercase tracking-wide">
            {{ bookingProbe || "Sin probar" }}
          </span>
        </div>
      </div>
    </div>

    <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <AppSelect
        id="preview-scenario"
        v-model="fixtureId"
        label="Escenario de prueba"
        :options="scenarioOptions"
        placeholder="Elegir escenario"
      />
      <AppSelect
        id="preview-forced-state"
        v-model="forcedState"
        label="Respuesta"
        :options="forcedOptions"
      />
      <div class="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">
        <p class="font-medium text-ink">Credenciales de prueba</p>
        <p data-testid="credentials-hint">
          admin/demo-admin · pro/demo-pro · dual/demo-dual · norte/demo-norte · camila.munoz@demo.test/demo-paciente
        </p>
      </div>
      <section
        data-testid="qa-synthetic-inbox"
        aria-label="Bandeja de correo sintética (QA)"
        class="max-h-16 overflow-y-auto rounded-lg border border-line bg-surface px-3 py-2 text-xs"
      >
        <p class="font-medium text-ink">Bandeja sintética (QA) · solo esta ejecución</p>
        <ul
          v-if="
            syntheticAccessEmails.length ||
            syntheticBookingEmails.length ||
            syntheticConsentEmails.length
          "
          class="mt-1 grid gap-1"
        >
          <li
            v-for="email in syntheticAccessEmails"
            :key="email.id"
            :data-testid="'qa-access-email-' + email.id"
            class="flex flex-wrap items-center justify-between gap-1 rounded border border-line bg-canvas px-2 py-1"
          >
            <span class="min-w-0 break-all text-ink">
              {{ maskedEmail(email.accountEmail) }} ·
              {{ email.kind === "verification" ? "Verificación" : "Recuperación" }} ·
              {{
                email.status === "sent"
                  ? "Correo simulado enviado"
                  : email.status === "used"
                    ? "Enlace utilizado"
                    : "Enlace vencido"
              }}
              · intento {{ email.attempts }}
            </span>
            <AppButton
              size="sm"
              variant="secondary"
              :data-testid="'qa-access-email-link-' + email.id"
              @click="openSyntheticAccessLink(email)"
            >
              {{
                email.kind === "verification"
                  ? "Abrir enlace de verificación"
                  : "Abrir enlace de recuperación"
              }}
            </AppButton>
          </li>
          <li
            v-for="email in syntheticBookingEmails"
            :key="email.bookingId"
            :data-testid="'qa-synthetic-email-' + email.bookingId"
            class="flex flex-wrap items-center justify-between gap-1 rounded border border-line bg-canvas px-2 py-1"
          >
            <span class="min-w-0 break-all text-ink">
              {{ maskedEmail(email.recipientEmail) }} ·
              {{ email.status === "sent" ? "Correo simulado enviado" : "Fallo simulado" }}
              · intento {{ email.attempts }}
            </span>
            <AppButton
              v-if="email.status === 'sent'"
              size="sm"
              variant="secondary"
              :data-testid="'qa-synthetic-email-link-' + email.bookingId"
              @click="openSyntheticManagementLink(email)"
            >
              Abrir enlace de gestión
            </AppButton>
          </li>
          <li
            v-for="email in syntheticConsentEmails"
            :key="email.requestId"
            :data-testid="'qa-consent-email-' + email.requestId"
            class="flex flex-wrap items-center justify-between gap-1 rounded border border-line bg-canvas px-2 py-1"
          >
            <span class="min-w-0 break-all text-ink">
              {{ maskedEmail(email.recipientEmail) }} ·
              Solicitud de consentimiento ·
              {{ email.status === "sent" ? "Correo simulado enviado" : "Fallo simulado" }}
              · intento {{ email.attempts }}
            </span>
            <AppButton
              v-if="email.status === 'sent'"
              size="sm"
              variant="secondary"
              :data-testid="'qa-consent-email-link-' + email.requestId"
              @click="openSyntheticConsentLink(email)"
            >
              Abrir enlace de consentimiento
            </AppButton>
          </li>
        </ul>
        <p v-else data-testid="qa-synthetic-inbox-empty" class="mt-1 text-muted">
          Sin correos simulados en esta ejecución.
        </p>
      </section>
    </div>

    <p v-if="scenarioNotice" data-testid="scenario-notice" class="mt-2 text-xs" role="status">
      {{ scenarioNotice }}
    </p>
  </section>
</template>
