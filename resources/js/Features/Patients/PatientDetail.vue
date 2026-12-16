<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import CopyCode from "../../Components/CopyCode.vue";
import FormSection from "../../Components/FormSection.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import Timeline from "../../Components/Timeline.vue";
import type { TimelineItem } from "../../Types";
import type { MockSession } from "../Shared/identity";
import {
  CONSENT_CHANNEL_LABELS,
  CONSENT_DECLARANT_LABELS,
  CONSENT_DECISION_LABELS,
  CONSENT_DECISION_TONES,
  CONSENT_PURPOSES,
  CONSENT_PURPOSE_LABELS,
  CONSENT_PURPOSE_SHORT_LABELS,
  CONSENT_RECORDER_LABELS,
  INVITATION_STATUS_LABELS,
  INVITATION_STATUS_TONES,
  PATIENT_STATUS_LABELS,
  PATIENT_STATUS_TONES,
  REPRESENTATIVE_RELATIONSHIPS,
  VERIFICATION_CODE,
  consentPreferenceLabel,
  currentConsentPreference,
  formatTimestamp,
  representativeRelationshipLabel,
  type ConsentDeclarant,
  type ConsentDecision,
  type ConsentPurpose,
  type Patient,
  type VerifyPatientInput,
} from "../Shared/patients";
import { isQaMode } from "../Identity/qa";
import { createMockPatientsAdapter } from "./adapters";
import ConsentNotice from "./ConsentNotice.vue";
import { requestClinicalOpen } from "../Clinical/navigation";
import { requestProgramOpen } from "../Programs/navigation";

const props = defineProps<{
  practiceId: string;
  session: MockSession;
  patient: Patient;
}>();

const emit = defineEmits<{
  (event: "changed", patient: Patient, notice: string): void;
  (event: "close"): void;
}>();

const adapter = createMockPatientsAdapter();
const qaMode = isQaMode();

const relationshipOptions = REPRESENTATIVE_RELATIONSHIPS.map((option) => ({
  value: option.value,
  label: option.label,
}));

const contactOpen = ref(false);
const contactForm = reactive({ email: "", phone: "" });
const contactError = ref("");
const contactNotice = ref("");
const revokedCodes = ref<string[]>([]);

const invitationError = ref("");
const invitationNotice = ref("");
const simulateFailure = ref(false);

const verifyMethod = ref<"email_code" | "representative">("email_code");
const verifyMethodModel = computed<string>({
  get: () => verifyMethod.value,
  set: (value) => {
    verifyMethod.value = value === "representative" ? "representative" : "email_code";
  },
});
const verifyCode = ref("");
const verifyError = ref("");
const verifyNotice = ref("");
const repName = ref("");
const repRelationship = ref("");
const repDeclaration = ref(false);

const consentForm = reactive<{
  purpose: ConsentPurpose;
  decision: ConsentDecision | "";
  declarant: ConsentDeclarant;
}>({
  purpose: "care",
  decision: "",
  declarant: "patient",
});
const purposeModel = computed<string>({
  get: () => consentForm.purpose,
  set: (value) => {
    consentForm.purpose = CONSENT_PURPOSES.includes(value as ConsentPurpose)
      ? (value as ConsentPurpose)
      : "care";
  },
});
const decisionModel = computed<string>({
  get: () => consentForm.decision,
  set: (value) => {
    consentForm.decision =
      value === "granted" || value === "declined" || value === "withdrawn"
        ? value
        : "";
  },
});
const declarantModel = computed<string>({
  get: () => consentForm.declarant,
  set: (value) => {
    consentForm.declarant = value === "representative" ? "representative" : "patient";
  },
});
const consentError = ref("");
const consentNotice = ref("");

const purposeOptions = CONSENT_PURPOSES.map((purpose) => ({
  value: purpose,
  label: CONSENT_PURPOSE_LABELS[purpose],
}));

const decisionOptions = [
  { value: "granted", label: CONSENT_DECISION_LABELS.granted },
  { value: "declined", label: CONSENT_DECISION_LABELS.declined },
  { value: "withdrawn", label: CONSENT_DECISION_LABELS.withdrawn },
];

const declarantOptions = [
  { value: "patient", label: CONSENT_DECLARANT_LABELS.patient },
  { value: "representative", label: CONSENT_DECLARANT_LABELS.representative },
];

const currentPreferences = computed(() =>
  CONSENT_PURPOSES.map((purpose) => {
    const decision = currentConsentPreference(props.patient.consent, purpose);
    return {
      purpose,
      label: CONSENT_PURPOSE_SHORT_LABELS[purpose],
      decision,
      decisionLabel: consentPreferenceLabel(decision),
      tone:
        decision === "undeclared"
          ? "neutral"
          : CONSENT_DECISION_TONES[decision],
    };
  }),
);

const consentTimeline = computed<TimelineItem[]>(() =>
  props.patient.consent.map((event) => ({
    id: event.id,
    action: `${CONSENT_PURPOSE_LABELS[event.purpose]} · ${CONSENT_DECISION_LABELS[event.decision]}`,
    date: formatTimestamp(event.at),
    user:
      `Declarante: ${event.declarantName} (${CONSENT_DECLARANT_LABELS[event.declarant]}` +
      (event.representativeRelationship
        ? ` · ${representativeRelationshipLabel(event.representativeRelationship)}`
        : "") +
      `) · Registra: ${event.recorderName} (${CONSENT_RECORDER_LABELS[event.recorder]})`,
    status: `${CONSENT_CHANNEL_LABELS[event.channel]} · ${event.noticeVersion}`,
  })),
);

function startContactEdit(): void {
  contactForm.email = props.patient.email;
  contactForm.phone = props.patient.phone;
  contactError.value = "";
  contactNotice.value = "";
  revokedCodes.value = [];
  contactOpen.value = true;
}

function cancelContactEdit(): void {
  contactOpen.value = false;
  contactError.value = "";
}

function saveContact(): void {
  contactError.value = "";
  contactNotice.value = "";
  const previousInvitation = props.patient.invitation?.token ?? "";
  const previousUnsubscribe = props.patient.unsubscribeToken ?? "";
  const wasVerified = props.patient.status === "verified";
  const result = adapter.updateContact(
    props.session,
    props.practiceId,
    props.patient.id,
    { email: contactForm.email, phone: contactForm.phone },
  );
  if (result.status !== "valid") {
    contactError.value = result.message;
    return;
  }
  const updated = result.data;
  const revoked: string[] = [];
  if (previousInvitation && updated.invitation?.token !== previousInvitation) {
    revoked.push(previousInvitation);
  }
  if (previousUnsubscribe && updated.unsubscribeToken !== previousUnsubscribe) {
    revoked.push(previousUnsubscribe);
  }
  let text = "Datos de contacto actualizados.";
  if (wasVerified) {
    text =
      "Contacto actualizado. Se revocaron los códigos anteriores y se reemitió la verificación del nuevo contacto. El historial clínico queda oculto hasta verificar nuevamente.";
  } else if (revoked.length > 0) {
    text =
      "Contacto actualizado. Se revocaron los enlaces anteriores y se emitieron nuevos códigos.";
  }
  revokedCodes.value = revoked;
  contactNotice.value = text;
  contactOpen.value = false;
  emit("changed", updated, text);
}

function sendInvitation(): void {
  invitationError.value = "";
  invitationNotice.value = "";
  const hadInvitation = props.patient.invitation !== null;
  const result = adapter.sendInvitation(props.session, props.practiceId, props.patient.id, {
    simulateFailure: qaMode && simulateFailure.value,
  });
  if (result.status !== "valid") {
    invitationError.value = result.message;
    return;
  }
  simulateFailure.value = false;
  const text = hadInvitation
    ? "Invitación reenviada. El enlace y el estado quedan disponibles para copiar."
    : "Invitación enviada. El enlace queda pendiente hasta que el paciente verifique su identidad o contacto.";
  invitationNotice.value = text;
  emit("changed", result.data, text);
}

function retryInvitation(): void {
  simulateFailure.value = false;
  sendInvitation();
}

function verify(): void {
  verifyError.value = "";
  verifyNotice.value = "";
  const input: VerifyPatientInput =
    verifyMethod.value === "email_code"
      ? { method: "email_code", code: verifyCode.value }
      : {
          method: "representative",
          representativeName: repName.value,
          representativeRelationship: repRelationship.value,
          declaration: repDeclaration.value,
        };
  const result = adapter.verifyPatient(
    props.session,
    props.practiceId,
    props.patient.id,
    input,
  );
  if (result.status !== "valid") {
    verifyError.value = result.message;
    return;
  }
  verifyCode.value = "";
  repDeclaration.value = false;
  const text =
    verifyMethod.value === "email_code"
      ? "Identidad y contacto verificados con el código sintético. La atención clínica del personal está disponible en Atenciones; el portal del paciente corresponde a una fase posterior."
      : "Autoridad del representante verificada mediante declaración sintética. Paciente verificado.";
  verifyNotice.value = text;
  emit("changed", result.data, text);
}

function recordConsent(): void {
  consentError.value = "";
  consentNotice.value = "";
  const decision = consentForm.decision;
  if (!decision) {
    consentError.value =
      "Seleccione de forma explícita si el consentimiento es otorgado, rechazado o retirado.";
    return;
  }
  const result = adapter.recordConsent(
    props.session,
    props.practiceId,
    props.patient.id,
    {
      purpose: consentForm.purpose,
      decision,
      declarant: consentForm.declarant,
    },
  );
  if (result.status !== "valid") {
    consentError.value = result.message;
    return;
  }
  const text = `Declaración registrada: ${CONSENT_PURPOSE_LABELS[consentForm.purpose]} · ${CONSENT_DECISION_LABELS[decision]} · declarante ${CONSENT_DECLARANT_LABELS[consentForm.declarant]}.`;
  consentNotice.value = text;
  emit("changed", result.data, text);
}

function onVerifyMethod(): void {
  verifyError.value = "";
  verifyNotice.value = "";
}

function openClinical(): void {
  requestClinicalOpen({ patientId: props.patient.id });
}

function openPrograms(): void {
  requestProgramOpen({ patientId: props.patient.id });
}
</script>

<template>
  <div class="space-y-4" data-testid="patient-detail">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <AppButton data-testid="patient-back" variant="ghost" size="sm" @click="emit('close')">
          ← Volver al directorio
        </AppButton>
        <h2 data-testid="patient-detail-name" class="mt-2 text-xl font-bold tracking-tight text-ink">
          {{ patient.fullName }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          RUT {{ patient.rut }} · Registro de prueba, sin datos reales.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <StatusBadge
          data-testid="patient-detail-status"
          :label="PATIENT_STATUS_LABELS[patient.status]"
          :tone="PATIENT_STATUS_TONES[patient.status]"
        />
        <StatusBadge
          v-if="patient.invitation"
          data-testid="patient-detail-invitation-status"
          :label="INVITATION_STATUS_LABELS[patient.invitation.status]"
          :tone="INVITATION_STATUS_TONES[patient.invitation.status]"
        />
        <AppButton
          v-if="patient.status === 'verified'"
          data-testid="patient-open-clinical"
          variant="secondary"
          size="sm"
          @click="openClinical"
        >
          Abrir atención clínica
        </AppButton>
        <AppButton
          v-if="patient.status === 'verified'"
          data-testid="patient-open-programs"
          variant="secondary"
          size="sm"
          @click="openPrograms"
        >
          Abrir Programas
        </AppButton>
      </div>
    </div>

    <AppAlert
      data-testid="patient-clinical-status"
      :title="
        patient.status === 'verified'
          ? 'Verificación completada; historial clínico en F-007'
          : 'Historial clínico bloqueado hasta verificar'
      "
      :tone="patient.status === 'verified' ? 'success' : 'warning'"
      role="status"
    >
      <template v-if="patient.status === 'verified'">
        La identidad/contacto está verificada. Esta sección de inscripción no muestra ni registra
        antecedentes clínicos; el portal de historial clínico corresponde a una fase posterior.
      </template>
      <template v-else>
        No hay acceso a historial clínico antes de verificar la identidad/contacto o la autoridad
        de un representante. Tampoco se solicitan datos clínicos en esta sección.
      </template>
    </AppAlert>

    <AppCard title="Datos de contacto" data-testid="patient-contact-card">
      <div class="grid gap-3">
        <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-xs text-muted">Correo electrónico</dt>
            <dd data-testid="patient-contact-email-value" class="break-all text-ink">{{ patient.email }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Teléfono</dt>
            <dd data-testid="patient-contact-phone-value" class="text-ink">{{ patient.phone }}</dd>
          </div>
        </dl>

        <div v-if="!contactOpen" class="flex flex-wrap gap-2">
          <AppButton data-testid="patient-contact-edit" variant="secondary" size="sm" @click="startContactEdit">
            Editar contacto
          </AppButton>
        </div>

        <form v-else class="grid gap-3 rounded-lg border border-line bg-canvas p-3" @submit.prevent="saveContact">
          <p v-if="patient.status === 'verified'" data-testid="patient-contact-verified-warning" class="text-xs text-muted">
            Al cambiar el contacto de un paciente verificado se revocarán los códigos anteriores
            (invitación y baja) y se reemitirá la verificación. El historial clínico quedará oculto
            hasta verificar el nuevo contacto.
          </p>
          <div class="grid gap-3 sm:grid-cols-2">
            <AppField
              id="patient-contact-email"
              v-model="contactForm.email"
              label="Correo electrónico"
              type="email"
              required
            />
            <AppField
              id="patient-contact-phone"
              v-model="contactForm.phone"
              label="Teléfono"
              type="tel"
              required
            />
          </div>
          <p v-if="contactError" data-testid="patient-contact-error" class="text-xs text-[var(--color-danger)]" role="alert">
            {{ contactError }}
          </p>
          <div class="flex flex-wrap gap-2">
            <AppButton data-testid="patient-contact-save" type="submit" size="sm">
              Guardar contacto
            </AppButton>
            <AppButton data-testid="patient-contact-cancel" variant="ghost" size="sm" @click="cancelContactEdit">
              Cancelar
            </AppButton>
          </div>
        </form>

        <p v-if="contactNotice" data-testid="patient-contact-notice" class="text-xs text-primary" role="status">
          {{ contactNotice }}
        </p>
        <div v-if="revokedCodes.length" data-testid="patient-revoked-codes" class="rounded-lg border border-line bg-canvas p-2 text-xs text-muted">
          <p class="font-medium text-ink">Códigos revocados:</p>
          <ul class="mt-1 space-y-0.5">
            <li v-for="code in revokedCodes" :key="code">
              <code class="break-all rounded bg-surface px-1 py-0.5 text-ink">{{ code }}</code>
            </li>
          </ul>
        </div>
      </div>
    </AppCard>

    <AppCard title="Verificación de identidad y autoridad" data-testid="patient-verify-card">
      <div class="grid gap-3">
        <template v-if="patient.status === 'verified'">
          <p data-testid="patient-verified-summary" class="text-sm text-ink">
            Identidad y contacto verificados el {{ formatTimestamp(patient.identityVerifiedAt) }}.
          </p>
          <p v-if="patient.representative" data-testid="patient-representative-summary" class="text-sm text-ink">
            Representante verificado: {{ patient.representative.name }} ·
            {{ representativeRelationshipLabel(patient.representative.relationship) }} · verificado
            el {{ formatTimestamp(patient.representative.verifiedAt) }}.
          </p>
          <p v-else class="text-xs text-muted">
            Verificación directa del paciente, sin representante registrado.
          </p>
        </template>
        <template v-else>
          <p class="text-xs text-muted">
            Estado provisional: no se asume consentimiento ni se muestra historial clínico. La
            verificación de autoridad se resolverá en una etapa posterior; aquí se usan resultados
            de prueba tipados.
          </p>
          <AppSelect
            id="patient-verify-method"
            v-model="verifyMethodModel"
            label="Método de verificación"
            :options="[
              { value: 'email_code', label: 'Código enviado al correo (simulado)' },
              { value: 'representative', label: 'Declaración de representante autorizado' },
            ]"
            @update:model-value="onVerifyMethod"
          />
          <template v-if="verifyMethod === 'email_code'">
            <AppField
              id="patient-verify-code"
              v-model="verifyCode"
              label="Código de verificación"
              help="Código sintético de 6 dígitos recibido por correo (simulación local)."
            />
            <p v-if="qaMode" data-testid="patient-verify-code-hint" class="text-xs text-muted">
              Entorno QA: código sintético de prueba {{ VERIFICATION_CODE }}.
            </p>
          </template>
          <template v-else>
            <div class="grid gap-3 sm:grid-cols-2">
              <AppField
                id="patient-rep-name"
                v-model="repName"
                label="Nombre de la persona representante"
                required
              />
              <AppSelect
                id="patient-rep-relationship"
                v-model="repRelationship"
                label="Vínculo o autoridad"
                :options="relationshipOptions"
                placeholder="Seleccionar vínculo"
                required
              />
            </div>
            <AppChoice
              id="patient-rep-declaration"
              v-model="repDeclaration"
              label="Declaro que cuento con autoridad verificable para representar al paciente."
              help="La verificación legal de autoridad se resolverá en una etapa posterior; no se asumen umbrales de edad ni reglas legales nuevas."
            />
          </template>
          <p v-if="verifyError" data-testid="patient-verify-error" class="text-xs text-[var(--color-danger)]" role="alert">
            {{ verifyError }}
          </p>
          <div>
            <AppButton data-testid="patient-verify-submit" size="sm" @click="verify">
              Verificar
            </AppButton>
          </div>
        </template>
        <p v-if="verifyNotice" data-testid="patient-verify-notice" class="text-xs text-primary" role="status">
          {{ verifyNotice }}
        </p>
      </div>
    </AppCard>

    <AppCard title="Invitación de enrolamiento" data-testid="patient-invitation-card">
      <div class="grid gap-3">
        <div v-if="patient.invitation" class="grid gap-2">
          <p class="flex flex-wrap items-center gap-2 text-sm text-ink">
            <span class="font-medium">Estado:</span>
            <StatusBadge
              data-testid="patient-invitation-status"
              :label="INVITATION_STATUS_LABELS[patient.invitation.status]"
              :tone="INVITATION_STATUS_TONES[patient.invitation.status]"
            />
          </p>
          <p data-testid="patient-invitation-meta" class="text-xs text-muted">
            Enviada: {{ formatTimestamp(patient.invitation.sentAt) }} · Vence:
            {{ formatTimestamp(patient.invitation.expiresAt) }} · Intentos:
            {{ patient.invitation.attempts }}
          </p>
          <p
            v-if="patient.invitation.lastError"
            data-testid="patient-invitation-last-error"
            class="text-xs text-[var(--color-danger)]"
          >
            Último error: {{ patient.invitation.lastError }}
          </p>
          <div data-testid="patient-invitation-code">
            <CopyCode
              :value="patient.invitation.token"
              label="Enlace/código de invitación (sin correo real)"
            />
          </div>
        </div>
        <p v-else data-testid="patient-invitation-none" class="text-sm text-muted">
          Aún no se ha enviado una invitación para este paciente.
        </p>

        <p v-if="patient.status === 'verified'" class="text-xs text-muted">
          El paciente está verificado; no necesita invitación de enrolamiento. Un cambio de
          contacto revoca los códigos anteriores y reemite la verificación.
        </p>

        <template v-if="patient.status === 'provisional'">
          <AppChoice
            v-if="qaMode"
            id="patient-invite-simulate-failure"
            v-model="simulateFailure"
            label="Simular fallo de envío (solo QA)"
            help="El enrolamiento y los códigos existentes se conservan para reintentar."
          />
          <div>
            <AppButton data-testid="patient-invite-send" size="sm" variant="secondary" @click="sendInvitation">
              {{ patient.invitation ? "Reenviar invitación" : "Enviar invitación" }}
            </AppButton>
          </div>
        </template>

        <AppAlert
          v-if="invitationError"
          data-testid="patient-invitation-error"
          title="No se pudo enviar la invitación"
          tone="danger"
          role="alert"
        >
          <p>{{ invitationError }}</p>
          <AppButton data-testid="patient-invite-retry" size="sm" variant="secondary" class="mt-2" @click="retryInvitation">
            Reintentar envío
          </AppButton>
        </AppAlert>
        <p v-if="invitationNotice" data-testid="patient-invitation-notice" class="text-xs text-primary" role="status">
          {{ invitationNotice }}
        </p>
        <p class="text-xs text-muted" data-testid="patient-invitation-no-mail">
          Entorno local en memoria: los códigos nuevos solo funcionan mientras esta vista siga
          abierta y se reinician al recargar. No se envían correos reales ni se usan URLs externas;
          los códigos fijos de la consulta permiten repetir el flujo.
        </p>
      </div>
    </AppCard>

    <AppCard title="Consentimientos y aviso de privacidad" data-testid="patient-consent-card">
      <div class="grid gap-4">
        <ConsentNotice id="patient-privacy" :initially-open="false" />

        <div data-testid="patient-consent-current" class="grid gap-2">
          <p class="text-sm font-semibold text-ink">Preferencia actual</p>
          <ul class="flex flex-wrap gap-2">
            <li
              v-for="item in currentPreferences"
              :key="item.purpose"
              :data-testid="'patient-preference-' + item.purpose"
              class="inline-flex items-center gap-2 rounded-lg border border-line px-2 py-1 text-xs text-ink"
            >
              <span>{{ item.label }}:</span>
              <StatusBadge :label="item.decisionLabel" :tone="item.tone" />
            </li>
          </ul>
          <p class="text-xs text-muted">
            El consentimiento de atención y el tratamiento de datos son decisiones separadas del
            marketing opcional. El marketing comienza sin marcar y rechazarlo no impide la reserva
            ni la atención.
          </p>
          <div v-if="patient.unsubscribeToken" data-testid="patient-unsubscribe-code">
            <CopyCode
              :value="patient.unsubscribeToken"
              label="Código de baja de marketing vigente (alcance acotado)"
            />
          </div>
        </div>

        <FormSection
          legend="Registrar declaración (personal asistencial)"
          description="El personal registra lo declarado por el paciente o por un representante verificado. No se asume consentimiento al inscribir al paciente."
        >
          <div class="grid gap-3 sm:grid-cols-3">
            <AppSelect
              id="patient-consent-purpose"
              v-model="purposeModel"
              label="Propósito"
              :options="purposeOptions"
              required
            />
            <AppSelect
              id="patient-consent-decision"
              v-model="decisionModel"
              label="Decisión"
              :options="decisionOptions"
              placeholder="Seleccionar decisión"
              required
            />
            <AppSelect
              id="patient-consent-declarant"
              v-model="declarantModel"
              label="Quién declara"
              :options="declarantOptions"
              required
            />
          </div>
          <p data-testid="patient-consent-declarant-note" class="text-xs text-muted">
            <template v-if="patient.representative">
              Representante verificado: {{ patient.representative.name }} ·
              {{ representativeRelationshipLabel(patient.representative.relationship) }}.
            </template>
            <template v-else>
              Sin representante verificado: solo puede declarar el paciente. Se rechazará una
              declaración de representante no verificado.
            </template>
          </p>
          <p data-testid="patient-consent-recorder-note" class="text-xs text-muted">
            Registrado por: {{ session.displayName }} (personal que registra, distinto de quien
            declara) · canal presencial · versión del aviso vigente.
          </p>
          <p v-if="consentError" data-testid="patient-consent-error" class="text-xs text-[var(--color-danger)]" role="alert">
            {{ consentError }}
          </p>
          <div>
            <AppButton data-testid="patient-consent-save" size="sm" @click="recordConsent">
              Registrar consentimiento
            </AppButton>
          </div>
          <p v-if="consentNotice" data-testid="patient-consent-notice" class="text-xs text-primary" role="status">
            {{ consentNotice }}
          </p>
        </FormSection>

        <div class="grid gap-2">
          <p class="text-sm font-semibold text-ink">Historial de consentimiento</p>
          <div v-if="patient.consent.length" data-testid="patient-consent-history">
            <Timeline :items="consentTimeline" />
          </div>
          <p v-else data-testid="patient-consent-empty" class="text-sm text-muted">
            Sin declaraciones de consentimiento registradas para este paciente.
          </p>
        </div>
      </div>
    </AppCard>
  </div>
</template>
