<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import AppSelect from "../../Components/AppSelect.vue";
import CopyCode from "../../Components/CopyCode.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import type { MockSession } from "../Shared/identity";
import {
  INVITATION_STATUS_LABELS,
  INVITATION_STATUS_TONES,
  REPRESENTATIVE_RELATIONSHIPS,
  VERIFICATION_CODE,
  formatTimestamp,
  representativeRelationshipLabel,
  type Patient,
  type VerifyPatientInput,
} from "../Shared/patients";
import { isQaMode } from "../Identity/qa";
import { createMockPatientsAdapter } from "./adapters";

const props = defineProps<{
  practiceId: string;
  session: MockSession;
  patient: Patient;
}>();

const emit = defineEmits<{
  (event: "changed", patient: Patient, notice: string): void;
}>();

const adapter = createMockPatientsAdapter();
const qaMode = isQaMode();

const relationshipOptions = REPRESENTATIVE_RELATIONSHIPS.map((option) => ({
  value: option.value,
  label: option.label,
}));

const { toast, ack, showToast, showAck, dismissToast, acknowledge } = useOperationFeedback();
const contactOpen = ref(false);
const contactForm = reactive({ email: "", phone: "" });
const contactError = ref("");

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
const repName = ref("");
const repRelationship = ref("");
const repDeclaration = ref(false);

function startContactEdit(): void {
  contactForm.email = props.patient.email;
  contactForm.phone = props.patient.phone;
  contactError.value = "";
  contactOpen.value = true;
}

function cancelContactEdit(): void {
  contactOpen.value = false;
  contactError.value = "";
}

function saveContact(): void {
  contactError.value = "";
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
      "Contacto actualizado. Se revocaron los códigos anteriores y el historial clínico queda oculto hasta verificar nuevamente.";
  } else if (revoked.length > 0) {
    text = "Contacto actualizado. Se revocaron los enlaces anteriores y se emitieron nuevos códigos.";
  }
  contactOpen.value = false;
  showAck({
    title: "Contacto actualizado",
    message: text,
    details: revoked.length ? [`Códigos revocados: ${revoked.join(", ")}`] : undefined,
  });
  emit("changed", updated, text);
}

function sendInvitation(): void {
  const hadInvitation = props.patient.invitation !== null;
  const result = adapter.sendInvitation(props.session, props.practiceId, props.patient.id, {
    simulateFailure: qaMode && simulateFailure.value,
  });
  if (result.status !== "valid") {
    showAck({
      title: "No se pudo enviar la invitación",
      message: result.message,
      tone: "danger",
    });
    return;
  }
  simulateFailure.value = false;
  const text = hadInvitation ? "Invitación reenviada." : "Invitación enviada.";
  showAck({ title: hadInvitation ? "Invitación reenviada" : "Invitación enviada", message: text });
  emit("changed", result.data, text);
}

function verify(): void {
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
      ? "Identidad y contacto verificados."
      : "Autoridad del representante verificada. Paciente verificado.";
  showAck({ title: "Verificación completada", message: text });
  emit("changed", result.data, text);
}

function onVerifyMethod(): void {
  verifyError.value = "";
}
</script>

<template>
  <div class="grid gap-4 text-sm" data-testid="patient-profile-panel">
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

        <div class="flex flex-wrap gap-2">
          <AppButton data-testid="patient-contact-edit" variant="secondary" size="sm" @click="startContactEdit">
            Editar contacto
          </AppButton>
        </div>
      </div>
    </AppCard>

    <AppModal :open="contactOpen" title="Editar contacto" bounded @close="cancelContactEdit">
      <form v-if="contactOpen" id="patient-contact-form" class="grid gap-3" @submit.prevent="saveContact">
        <p v-if="patient.status === 'verified'" data-testid="patient-contact-verified-warning" class="text-xs text-muted">
          Al cambiar el contacto se revocarán los códigos anteriores y se reemitirá la
          verificación; el historial clínico quedará oculto hasta verificar.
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
      </form>
      <template #actions>
        <AppButton data-testid="patient-contact-cancel" variant="ghost" size="sm" @click="cancelContactEdit">
          Cancelar
        </AppButton>
        <AppButton data-testid="patient-contact-save" type="submit" form="patient-contact-form" size="sm">
          Guardar contacto
        </AppButton>
      </template>
    </AppModal>

    <AppCard title="Verificación e invitación" data-testid="patient-verify-card">
      <div class="grid gap-4">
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
          </template>
          <template v-else>
            <AppSelect
              id="patient-verify-method"
              v-model="verifyMethodModel"
              label="Método de verificación"
              :options="[
                { value: 'email_code', label: 'Código al correo' },
                { value: 'representative', label: 'Declaración de representante autorizado' },
              ]"
              @update:model-value="onVerifyMethod"
            />
            <template v-if="verifyMethod === 'email_code'">
              <AppField
                id="patient-verify-code"
                v-model="verifyCode"
                label="Código de verificación"
                help="Código de 6 dígitos recibido por correo."
              />
              <p v-if="qaMode" data-testid="patient-verify-code-hint" class="text-xs text-muted">
                Código QA: {{ VERIFICATION_CODE }}.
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
        </div>

        <div class="grid gap-2 border-t border-line pt-3" data-testid="patient-invitation-card">
          <template v-if="patient.status === 'provisional'">
            <div class="grid gap-2">
              <p class="text-sm font-semibold text-ink">Invitación de enrolamiento</p>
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
                    label="Enlace/código de invitación"
                  />
                </div>
              </div>
              <p v-else data-testid="patient-invitation-none" class="text-sm text-muted">
                Aún no se ha enviado una invitación para este paciente.
              </p>

              <AppChoice
                v-if="qaMode"
                id="patient-invite-simulate-failure"
                v-model="simulateFailure"
                label="Simular fallo de envío (solo QA)"
              />
              <div>
                <AppButton data-testid="patient-invite-send" size="sm" variant="secondary" @click="sendInvitation">
                  {{ patient.invitation ? "Reenviar invitación" : "Enviar invitación" }}
                </AppButton>
              </div>

              <p v-if="qaMode" class="text-xs text-muted" data-testid="patient-invitation-no-mail">
                QA: los códigos nuevos funcionan solo mientras esta vista siga abierta y se reinician
                al recargar. No se envían correos reales.
              </p>
            </div>
          </template>

          <template v-else>
            <AppDisclosure
              id="patient-invitation-history"
              title="Historial de invitación"
              :initially-open="false"
            >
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
                    label="Enlace/código de invitación"
                  />
                </div>
              </div>
              <p v-else data-testid="patient-invitation-none" class="text-sm text-muted">
                Sin invitación registrada.
              </p>
            </AppDisclosure>
          </template>
        </div>
      </div>
    </AppCard>

    <AppOperationFeedback
      :toast="toast"
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledge"
    />
  </div>
</template>
