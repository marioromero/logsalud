<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppField from "../../Components/AppField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import {
  CONSENT_DECLARANT_LABELS,
  CONSENT_DECISION_LABELS,
  CONSENT_PURPOSE_LABELS,
  REPRESENTATIVE_RELATIONSHIPS,
  TRANSACTIONAL_DETAIL,
  TRANSACTIONAL_LABEL,
  representativeRelationshipLabel,
  type ConsentDeclarant,
  type InvitationConsentReceipt,
  type PublicInvitationStatus,
  type PublicInvitationVerified,
  type PublicInvitationView,
  type VerifyPatientInput,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";
import ConsentNotice from "./ConsentNotice.vue";

const adapter = createMockPatientsAdapter();

const relationshipOptions = REPRESENTATIVE_RELATIONSHIPS.map((option) => ({
  value: option.value,
  label: option.label,
}));

const token = ref("");
const reviewedToken = ref("");
const view = ref<PublicInvitationView | null>(null);
const error = ref("");

const verifyMethod = ref<"email_code" | "representative">("email_code");
const verifyMethodModel = computed<string>({
  get: () => verifyMethod.value,
  set: (value) => {
    verifyMethod.value = value === "representative" ? "representative" : "email_code";
  },
});
const verifyCode = ref("");
const repName = ref("");
const repRelationship = ref("");
const repDeclaration = ref(false);
const verifyError = ref("");
const verified = ref<PublicInvitationVerified | null>(null);

const consent = reactive<{
  care: boolean;
  data: boolean;
  marketing: boolean;
  declarant: ConsentDeclarant;
}>({
  care: false,
  data: false,
  marketing: false,
  declarant: "patient",
});
const declarantModel = computed<string>({
  get: () => consent.declarant,
  set: (value) => {
    consent.declarant = value === "representative" ? "representative" : "patient";
  },
});
const declarantOptions = computed(() => {
  const options = [{ value: "patient", label: CONSENT_DECLARANT_LABELS.patient }];
  if (verified.value?.representativeName) {
    options.push({
      value: "representative",
      label: `${CONSENT_DECLARANT_LABELS.representative} (${verified.value.representativeName})`,
    });
  }
  return options;
});
const consentError = ref("");
const consentReceipt = ref<InvitationConsentReceipt | null>(null);

function outcomeLabel(status: PublicInvitationStatus): string {
  if (status === "verified") {
    return "Verificada";
  }
  if (status === "expired") {
    return "Expirada";
  }
  if (status === "revoked") {
    return "Revocada";
  }
  if (status === "invalid") {
    return "Invalidada";
  }
  return "Pendiente";
}

function outcomeTone(status: PublicInvitationStatus): "success" | "warning" | "danger" | "info" {
  if (status === "verified") {
    return "success";
  }
  if (status === "invalid" || status === "revoked") {
    return "danger";
  }
  if (status === "expired") {
    return "warning";
  }
  return "info";
}

function outcomeTitle(status: PublicInvitationStatus): string {
  if (status === "verified") {
    return "Invitación ya verificada";
  }
  if (status === "expired") {
    return "Invitación expirada";
  }
  if (status === "revoked") {
    return "Invitación revocada";
  }
  return "Invitación no válida";
}

function outcomeMessage(status: PublicInvitationStatus): string {
  if (status === "verified") {
    return "Este enlace ya fue utilizado para verificar la invitación. No se muestran datos del paciente ni historial clínico.";
  }
  if (status === "expired") {
    return "El enlace de invitación expiró. Solicita un nuevo enlace a la consulta; no se muestran datos del paciente.";
  }
  if (status === "revoked") {
    return "Un cambio de contacto revocó este enlace. Solicita un nuevo enlace a la consulta; no se muestran datos del paciente.";
  }
  return "El código no corresponde a una invitación vigente o fue invalidado. Solicita un nuevo enlace a la consulta; no se muestran datos del paciente.";
}

function review(): void {
  error.value = "";
  verifyError.value = "";
  consentError.value = "";
  consentReceipt.value = null;
  verified.value = null;
  view.value = null;
  const clean = token.value.trim();
  if (!clean) {
    error.value = "Ingresa el código de invitación.";
    return;
  }
  const result = adapter.reviewInvitationToken(clean);
  if (result.status !== "valid") {
    error.value = result.message;
    return;
  }
  reviewedToken.value = clean;
  view.value = result.data;
}

function submitVerification(): void {
  verifyError.value = "";
  const input: VerifyPatientInput =
    verifyMethod.value === "email_code"
      ? { method: "email_code", code: verifyCode.value }
      : {
          method: "representative",
          representativeName: repName.value,
          representativeRelationship: repRelationship.value,
          declaration: repDeclaration.value,
        };
  const result = adapter.verifyInvitation(reviewedToken.value, input);
  if (result.status !== "valid") {
    verifyError.value = result.message;
    return;
  }
  verified.value = result.data;
  view.value = null;
  verifyCode.value = "";
  repDeclaration.value = false;
  consent.care = false;
  consent.data = false;
  consent.marketing = false;
  consent.declarant = "patient";
  consentError.value = "";
  consentReceipt.value = null;
}

function submitConsent(): void {
  consentError.value = "";
  const result = adapter.recordInvitationConsent(reviewedToken.value, {
    care: consent.care,
    data: consent.data,
    marketing: consent.marketing,
    declarant: consent.declarant,
  });
  if (result.status !== "valid") {
    consentError.value = result.message;
    return;
  }
  consentReceipt.value = result.data;
}
</script>

<template>
  <AppCard
    title="Enrolamiento de paciente"
    caption="Revisa tu invitación y declara tus consentimientos. Sin portal clínico ni datos de salud."
    data-testid="invitation-enrollment"
  >
    <div class="grid gap-4">
      <div class="grid gap-1 text-xs text-muted">
        <p>
          Ingresa el código de invitación entregado por la consulta. Los códigos nuevos solo
          funcionan mientras esta vista permanezca abierta; al recargar se reinician. No se envían
          correos reales ni se usan URLs externas.
        </p>
        <p>
          No se muestran datos del paciente ni historial clínico antes de completar la
          verificación; tampoco se abre un portal clínico.
        </p>
      </div>

      <form class="flex flex-wrap items-end gap-2" @submit.prevent="review">
        <label class="min-w-0 flex-1 text-sm font-medium text-ink">
          Código de invitación
          <input
            v-model="token"
            data-testid="invitation-token-input"
            type="text"
            autocomplete="off"
            placeholder="invite-…"
            class="field mt-1.5"
          />
        </label>
        <AppButton data-testid="invitation-review" type="submit" size="sm" variant="secondary">
          Revisar invitación
        </AppButton>
      </form>

      <AppDisclosure
        id="invitation-examples"
        title="Códigos fijos de prueba"
        description="Ejemplos reproducibles para revisar cada resultado de invitación."
        :initially-open="false"
      >
        <ul class="space-y-1 text-xs text-muted" data-testid="invitation-fixture-codes">
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">invite-central-pac-central-001-1</code>
            · Pendiente (código de verificación 482913)
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">invite-central-pac-central-004-2</code>
            · Expirada
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">invite-central-pac-central-007-1</code>
            · Invalidada
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">invite-central-revocada-001</code>
            · Revocada
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">invite-central-pac-central-002-1</code>
            · Ya verificada
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">invite-norte-pac-norte-002-1</code>
            · Pendiente (para declaración de representante)
          </li>
        </ul>
      </AppDisclosure>

      <AppAlert
        v-if="error"
        data-testid="invitation-error"
        title="No se pudo revisar la invitación"
        tone="danger"
        role="alert"
      >
        {{ error }}
      </AppAlert>

      <section
        v-if="view && view.status !== 'pending'"
        data-testid="invitation-outcome"
        :data-status="view.status"
        class="grid gap-2 rounded-lg border border-line bg-canvas p-3"
      >
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge :label="outcomeLabel(view.status)" :tone="outcomeTone(view.status)" />
          <p data-testid="invitation-outcome-title" class="text-sm font-semibold text-ink">
            {{ outcomeTitle(view.status) }}
          </p>
        </div>
        <p data-testid="invitation-outcome-message" class="text-xs text-muted">
          {{ outcomeMessage(view.status) }}
        </p>
      </section>

      <section
        v-if="view && view.status === 'pending'"
        data-testid="invitation-pending"
        data-status="pending"
        class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
      >
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge label="Pendiente" tone="info" />
          <p class="text-sm font-semibold text-ink">Invitación pendiente de verificación</p>
        </div>
        <p class="text-xs text-muted">
          No se muestran datos del paciente ni historial antes de completar la verificación. La
          verificación es local; no se envía correo real ni se abre un portal clínico.
        </p>
        <AppSelect
          id="invitation-verify-method"
          v-model="verifyMethodModel"
          label="Método de verificación"
          :options="[
            { value: 'email_code', label: 'Código de verificación recibido por correo' },
            { value: 'representative', label: 'Declaración de representante autorizado' },
          ]"
        />
        <template v-if="verifyMethod === 'email_code'">
          <AppField
            id="invitation-verify-code"
            v-model="verifyCode"
            label="Código de verificación"
            help="Código de 6 dígitos recibido por correo. En esta vista local de prueba: 482913."
          />
        </template>
        <template v-else>
          <div class="grid gap-3 sm:grid-cols-2">
            <AppField
              id="invitation-rep-name"
              v-model="repName"
              label="Nombre de la persona representante"
              required
            />
            <AppSelect
              id="invitation-rep-relationship"
              v-model="repRelationship"
              label="Vínculo o autoridad"
              :options="relationshipOptions"
              placeholder="Seleccionar vínculo"
              required
            />
          </div>
          <AppChoice
            id="invitation-rep-declaration"
            v-model="repDeclaration"
            label="Declaro que cuento con autoridad verificable para representar al paciente."
            help="La verificación legal de autoridad se resolverá en una etapa posterior."
          />
        </template>
        <p v-if="verifyError" data-testid="invitation-verify-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ verifyError }}
        </p>
        <div>
          <AppButton data-testid="invitation-verify-submit" size="sm" @click="submitVerification">
            Verificar invitación
          </AppButton>
        </div>
      </section>

      <section
        v-if="verified"
        data-testid="invitation-verified"
        class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
      >
        <AppAlert
          data-testid="invitation-verified-alert"
          title="Verificación completada"
          tone="success"
          role="status"
        >
          Verificación completada para {{ verified.patientName }}. Revisa el aviso y declara tus
          consentimientos por separado. No se muestra historial clínico ni se abre un portal.
        </AppAlert>

        <ConsentNotice id="invitation-privacy" />

        <p data-testid="invitation-transactional-note" class="text-xs text-muted">
          <span class="font-medium text-ink">{{ TRANSACTIONAL_LABEL }}.</span>
          {{ TRANSACTIONAL_DETAIL }}
        </p>

        <div class="grid gap-2">
          <AppChoice
            id="invitation-consent-care"
            v-model="consent.care"
            label="Consentimiento para la atención (necesario)"
            help="Declaro que acepto la atención y sus condiciones. No viene marcado por defecto."
          />
          <AppChoice
            id="invitation-consent-data"
            v-model="consent.data"
            label="Tratamiento de datos personales (necesario)"
            help="Declaro que acepto el tratamiento de mis datos. No viene marcado por defecto."
          />
          <AppChoice
            id="invitation-consent-marketing"
            v-model="consent.marketing"
            label="Comunicaciones de marketing (opcional)"
            help="Opcional y desactivado por defecto. Rechazarlo no impide la inscripción ni la atención."
          />
        </div>

        <AppSelect
          id="invitation-consent-declarant"
          v-model="declarantModel"
          label="Quién declara"
          :options="declarantOptions"
          required
        />
        <p
          v-if="verified.representativeName"
          data-testid="invitation-representative-note"
          class="text-xs text-muted"
        >
          Representante verificado: {{ verified.representativeName }} ·
          {{ representativeRelationshipLabel(verified.representativeRelationship ?? "") }}.
        </p>

        <p v-if="consentError" data-testid="invitation-consent-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ consentError }}
        </p>
        <div>
          <AppButton data-testid="invitation-consent-submit" size="sm" @click="submitConsent">
            Registrar consentimientos
          </AppButton>
        </div>

        <div
          v-if="consentReceipt"
          data-testid="invitation-consent-confirmation"
          class="grid gap-2 rounded-lg border border-line bg-surface p-3 text-xs text-muted"
        >
          <p class="text-sm font-semibold text-ink">Consentimientos registrados</p>
          <p>
            Versión del aviso: {{ consentReceipt.noticeVersion }} ·
            {{ CONSENT_PURPOSE_LABELS.care }}: {{ CONSENT_DECISION_LABELS[consentReceipt.choices.care] }} ·
            {{ CONSENT_PURPOSE_LABELS.data }}: {{ CONSENT_DECISION_LABELS[consentReceipt.choices.data] }} ·
            {{ CONSENT_PURPOSE_LABELS.marketing }}: {{ CONSENT_DECISION_LABELS[consentReceipt.choices.marketing] }}
          </p>
          <p data-testid="invitation-consent-declarant-summary">
            Declarante: {{ consentReceipt.declarantName }} ({{ CONSENT_DECLARANT_LABELS[consentReceipt.declarant] }}).
          </p>
          <p v-if="consentReceipt.unsubscribeToken">
            Código de baja de marketing:
            <code data-testid="invitation-unsubscribe-token" class="break-all rounded bg-canvas px-1 py-0.5 text-ink">{{ consentReceipt.unsubscribeToken }}</code>
          </p>
          <p v-else data-testid="invitation-marketing-declined-note">
            Marketing rechazado: la inscripción y las comunicaciones necesarias se mantienen.
          </p>
          <p data-testid="invitation-no-portal">
            Sin portal clínico ni historial: la ficha clínica y el portal del paciente corresponden a
            una fase posterior.
          </p>
        </div>
      </section>
    </div>
  </AppCard>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  min-width: 0;
  border-radius: 0.5rem;
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  color: var(--color-ink);
  padding: 0.5rem 0.65rem;
  font-size: 0.875rem;
}
</style>
