<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, watch } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import ConsentNotice from "./ConsentNotice.vue";
import {
  createPatientAccount,
  inspectResetToken,
  requestPasswordReset,
  resetPasswordWithToken,
  resendVerificationEmail,
  signInWithPassword,
  type PendingAccessAction,
} from "./patientAccess";

const props = withDefaults(
  defineProps<{
    open: boolean;
    practiceId: string;
    practiceName?: string;
    request?: PendingAccessAction | null;
  }>(),
  { practiceName: "", request: null },
);

const emit = defineEmits<{
  (event: "close"): void;
  (event: "guest"): void;
  (event: "authenticated"): void;
  (event: "reset-complete", email: string): void;
}>();

type AccessView =
  | "choice"
  | "signin"
  | "register"
  | "verify-pending"
  | "recovery"
  | "recovery-sent"
  | "reset"
  | "link-invalid";

const view = ref<AccessView>("choice");
const email = ref("");
const password = ref("");
const confirmation = ref("");
const resetToken = ref("");
const error = ref("");
const notice = ref("");
const fieldErrors = reactive({ email: "", password: "", confirmation: "" });
const { toast, dismissToast, showToast } = useOperationFeedback();

const title = ref("Reservar hora");

function syncTitle(): void {
  switch (view.value) {
    case "choice":
      title.value = "Reservar hora";
      break;
    case "signin":
      title.value = "Iniciar sesión";
      break;
    case "register":
      title.value = "Crear cuenta";
      break;
    case "verify-pending":
      title.value = "Revisa tu correo";
      break;
    case "recovery":
      title.value = "Recuperar contraseña";
      break;
    case "recovery-sent":
      title.value = "Recuperar contraseña";
      break;
    case "reset":
      title.value = "Nueva contraseña";
      break;
    case "link-invalid":
      title.value = "Enlace no disponible";
      break;
  }
}

function clearErrors(): void {
  error.value = "";
  fieldErrors.email = "";
  fieldErrors.password = "";
  fieldErrors.confirmation = "";
}

function clearPasswords(): void {
  password.value = "";
  confirmation.value = "";
}

function setView(next: AccessView): void {
  clearErrors();
  clearPasswords();
  notice.value = "";
  view.value = next;
  syncTitle();
}

function initializeFromRequest(request: PendingAccessAction | null): void {
  clearErrors();
  clearPasswords();
  notice.value = "";
  resetToken.value = "";
  if (!request) {
    email.value = "";
    setView("choice");
    return;
  }
  if (request.kind === "verification") {
    email.value = request.email ?? "";
    view.value = "signin";
    syncTitle();
    notice.value = "Correo verificado. Ya puedes iniciar sesión.";
    return;
  }
  if (request.kind === "reset") {
    resetToken.value = request.token ?? "";
    const inspected = inspectResetToken(resetToken.value);
    if (inspected.status === "valid") {
      email.value = inspected.data.email;
      setView("reset");
    } else {
      email.value = "";
      setView("link-invalid");
      notice.value = "Este enlace ya no está disponible.";
    }
    return;
  }
  email.value = "";
  setView("link-invalid");
  notice.value = "Este enlace ya no está disponible.";
}

function focusDialogContent(): void {
  void nextTick(() => {
    const root = document.querySelector('[data-testid="patient-access-dialog"]');
    const panel = root?.closest('[role="dialog"]') as HTMLElement | null;
    if (!panel) {
      return;
    }
    if (!panel.contains(document.activeElement)) {
      const target = panel.querySelector<HTMLElement>(
        'input:not([disabled]), button:not([disabled])',
      );
      (target ?? panel).focus();
    }
  });
}

function onWindowKeydown(event: KeyboardEvent): void {
  if (!props.open || event.key !== "Escape") {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  closeDialog();
}

function removeWindowListener(): void {
  window.removeEventListener("keydown", onWindowKeydown, true);
}

watch(
  () => props.open,
  (open) => {
    removeWindowListener();
    if (open) {
      initializeFromRequest(props.request);
      window.addEventListener("keydown", onWindowKeydown, true);
      focusDialogContent();
    } else {
      clearErrors();
      clearPasswords();
      notice.value = "";
      resetToken.value = "";
    }
  },
  { immediate: true },
);

watch(view, () => {
  if (props.open) {
    focusDialogContent();
  }
});

onBeforeUnmount(removeWindowListener);

watch(
  () => props.request,
  (request) => {
    if (props.open) {
      initializeFromRequest(request);
    }
  },
);

function closeDialog(): void {
  clearPasswords();
  emit("close");
}

function submitSignIn(): void {
  clearErrors();
  if (!email.value.trim()) {
    error.value = "No fue posible iniciar sesión. Revisa tus datos.";
    return;
  }
  const result = signInWithPassword({
    email: email.value,
    password: password.value,
    practiceId: props.practiceId,
  });
  if (result.status !== "valid") {
    error.value =
      result.status === "invalid"
        ? result.message
        : "No fue posible iniciar sesión. Revisa tus datos.";
    return;
  }
  clearPasswords();
  emit("authenticated");
}

function submitRegister(): void {
  clearErrors();
  const result = createPatientAccount({
    email: email.value,
    password: password.value,
    confirmation: confirmation.value,
  });
  if (result.status !== "valid") {
    if (result.status === "invalid") {
      if (result.field === "email") {
        fieldErrors.email = result.message;
      } else if (result.field === "password") {
        fieldErrors.password = result.message;
      } else if (result.field === "confirmation") {
        fieldErrors.confirmation = result.message;
      } else {
        error.value = result.message;
      }
    } else {
      error.value = "No fue posible crear la cuenta. Revisa tus datos.";
    }
    return;
  }
  email.value = result.data.email;
  clearPasswords();
  setView("verify-pending");
}

function resendVerification(): void {
  clearErrors();
  const result = resendVerificationEmail(email.value);
  if (result.status !== "valid") {
    error.value = "No fue posible reenviar el enlace. Intenta nuevamente.";
    return;
  }
  showToast(result.data.message);
}

function submitRecovery(): void {
  clearErrors();
  const result = requestPasswordReset(email.value);
  if (result.status !== "valid") {
    if (result.status === "invalid" && result.field === "email") {
      fieldErrors.email = result.message;
    } else {
      error.value = "No fue posible enviar la solicitud. Intenta nuevamente.";
    }
    return;
  }
  setView("recovery-sent");
}

function submitReset(): void {
  clearErrors();
  const result = resetPasswordWithToken({
    token: resetToken.value,
    password: password.value,
    confirmation: confirmation.value,
  });
  if (result.status !== "valid") {
    if (result.status === "invalid") {
      if (result.field === "password") {
        fieldErrors.password = result.message;
      } else if (result.field === "confirmation") {
        fieldErrors.confirmation = result.message;
      } else {
        setView("link-invalid");
        notice.value = "Este enlace ya no está disponible.";
      }
    } else {
      error.value = "No fue posible guardar la contraseña. Intenta nuevamente.";
    }
    return;
  }
  const emailResult = result.data.email;
  clearPasswords();
  emit("reset-complete", emailResult);
}

function backToSignIn(): void {
  setView("signin");
}

function backToChoice(): void {
  const retained = email.value;
  setView("choice");
  email.value = retained;
}
</script>

<template>
  <AppModal :open="open" :title="title" bounded @close="closeDialog">
    <div data-testid="patient-access-dialog" class="grid gap-3 text-sm">
      <template v-if="view === 'choice'">
        <div class="grid gap-3">
          <AppButton data-testid="access-signin-open" @click="setView('signin')">
            Iniciar sesión
          </AppButton>
          <AppButton
            data-testid="access-register-open"
            variant="secondary"
            @click="setView('register')"
          >
            Crear una cuenta
          </AppButton>
          <div class="flex justify-center pt-1">
            <AppButton
              data-testid="access-guest"
              variant="ghost"
              @click="emit('guest')"
            >
              Continuar sin iniciar sesión
            </AppButton>
          </div>
        </div>
      </template>

      <template v-else-if="view === 'signin'">
        <p
          v-if="notice"
          data-testid="access-notice"
          class="rounded-lg border border-line bg-canvas p-3 text-xs text-ink"
          role="status"
        >
          {{ notice }}
        </p>
        <AppField
          id="patient-access-email"
          v-model="email"
          label="Correo electrónico"
          type="email"
          autocomplete="username"
          :error="fieldErrors.email"
        />
        <AppField
          id="patient-access-password"
          v-model="password"
          label="Contraseña"
          type="password"
          autocomplete="current-password"
          :error="fieldErrors.password"
        />
        <p
          v-if="error"
          data-testid="access-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ error }}
        </p>
      </template>

      <template v-else-if="view === 'register'">
        <AppField
          id="patient-access-register-email"
          v-model="email"
          label="Correo electrónico"
          type="email"
          autocomplete="email"
          required
          :error="fieldErrors.email"
        />
        <AppField
          id="patient-access-register-password"
          v-model="password"
          label="Contraseña"
          type="password"
          autocomplete="new-password"
          help="Al menos 15 caracteres"
          required
          :error="fieldErrors.password"
        />
        <AppField
          id="patient-access-register-confirmation"
          v-model="confirmation"
          label="Repetir contraseña"
          type="password"
          autocomplete="new-password"
          required
          :error="fieldErrors.confirmation"
        />
        <ConsentNotice
          id="patient-register-privacy"
          :practice-name="practiceName"
          :initially-open="false"
        />
        <p
          v-if="error"
          data-testid="access-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ error }}
        </p>
      </template>

      <template v-else-if="view === 'verify-pending'">
        <p data-testid="access-verify-message" class="text-sm text-ink">
          Solicitud de correo simulada. Abre el enlace de verificación para continuar.
        </p>
        <p data-testid="access-verify-email" class="break-all text-xs text-muted">
          {{ email }}
        </p>
        <p
          v-if="error"
          data-testid="access-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ error }}
        </p>
      </template>

      <template v-else-if="view === 'recovery'">
        <p data-testid="access-recovery-help" class="text-xs text-muted">
          Ingresa tu correo electrónico y te enviaremos un enlace para recuperar tu contraseña.
        </p>
        <AppField
          id="patient-access-recovery-email"
          v-model="email"
          label="Correo electrónico"
          type="email"
          autocomplete="email"
          :error="fieldErrors.email"
        />
        <p
          v-if="error"
          data-testid="access-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ error }}
        </p>
      </template>

      <template v-else-if="view === 'recovery-sent'">
        <p data-testid="access-recovery-message" class="text-sm text-ink">
          Si corresponde, recibirás un enlace en tu correo.
        </p>
        <p data-testid="access-recovery-simulated" class="text-xs text-muted">
          Solicitud de correo simulada.
        </p>
      </template>

      <template v-else-if="view === 'reset'">
        <p
          v-if="notice"
          data-testid="access-notice"
          class="text-xs text-muted"
          role="status"
        >
          {{ notice }}
        </p>
        <AppField
          id="patient-access-reset-password"
          v-model="password"
          label="Contraseña"
          type="password"
          autocomplete="new-password"
          help="Al menos 15 caracteres"
          required
          :error="fieldErrors.password"
        />
        <AppField
          id="patient-access-reset-confirmation"
          v-model="confirmation"
          label="Repetir contraseña"
          type="password"
          autocomplete="new-password"
          required
          :error="fieldErrors.confirmation"
        />
        <p
          v-if="error"
          data-testid="access-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ error }}
        </p>
      </template>

      <template v-else>
        <p
          data-testid="access-link-message"
          class="text-sm text-ink"
        >
          {{ notice || "Este enlace ya no está disponible." }}
        </p>
      </template>
    </div>

    <template #actions>
      <template v-if="view === 'signin'">
        <AppButton
          data-testid="access-forgot"
          variant="ghost"
          @click="setView('recovery')"
        >
          Olvidé mi contraseña
        </AppButton>
        <AppButton
          data-testid="access-guest"
          variant="ghost"
          @click="emit('guest')"
        >
          Continuar sin iniciar sesión
        </AppButton>
        <AppButton data-testid="access-back" variant="secondary" @click="backToChoice">
          Volver
        </AppButton>
        <AppButton data-testid="access-signin-submit" @click="submitSignIn">
          Iniciar sesión
        </AppButton>
      </template>
      <template v-else-if="view === 'register'">
        <AppButton data-testid="access-back" variant="secondary" @click="backToChoice">
          Volver
        </AppButton>
        <AppButton data-testid="access-register-submit" @click="submitRegister">
          Crear cuenta
        </AppButton>
      </template>
      <template v-else-if="view === 'verify-pending'">
        <AppButton
          data-testid="access-verify-signin"
          variant="secondary"
          @click="setView('signin')"
        >
          Volver a iniciar sesión
        </AppButton>
        <AppButton data-testid="access-resend" @click="resendVerification">
          Reenviar enlace
        </AppButton>
      </template>
      <template v-else-if="view === 'recovery'">
        <AppButton data-testid="access-back" variant="secondary" @click="backToSignIn">
          Volver
        </AppButton>
        <AppButton data-testid="access-recovery-submit" @click="submitRecovery">
          Enviar enlace
        </AppButton>
      </template>
      <template v-else-if="view === 'recovery-sent'">
        <AppButton data-testid="access-recovery-signin" @click="backToSignIn">
          Volver a iniciar sesión
        </AppButton>
      </template>
      <template v-else-if="view === 'reset'">
        <AppButton
          data-testid="access-reset-signin"
          variant="secondary"
          @click="backToSignIn"
        >
          Volver a iniciar sesión
        </AppButton>
        <AppButton data-testid="access-reset-submit" @click="submitReset">
          Guardar contraseña
        </AppButton>
      </template>
      <template v-else-if="view === 'link-invalid'">
        <AppButton
          data-testid="access-link-signin"
          variant="secondary"
          @click="backToSignIn"
        >
          Volver a iniciar sesión
        </AppButton>
        <AppButton data-testid="access-link-request" @click="setView('recovery')">
          Solicitar un nuevo enlace
        </AppButton>
      </template>
    </template>
  </AppModal>
  <AppOperationFeedback :toast="toast" @dismiss-toast="dismissToast" />
</template>
