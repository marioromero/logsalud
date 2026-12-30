<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { Clock, Mail, Phone } from "lucide-vue-next";
import AppButton from "../../Components/AppButton.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import BrandMark from "../../Components/BrandMark.vue";
import ThemeToggle from "../../Components/ThemeToggle.vue";
import PatientAppointmentManager from "../Agenda/PatientAppointmentManager.vue";
import PublicBooking from "../Agenda/PublicBooking.vue";
import { WEEKDAY_NAMES, defaultWeek, practiceWeek } from "../Agenda/weekly";
import InvitationEnrollment from "../Patients/InvitationEnrollment.vue";
import MarketingPreferences from "../Patients/MarketingPreferences.vue";
import PatientAccessDialog from "../Patients/PatientAccessDialog.vue";
import {
  hasValidPatientSession,
  logoutPatientSession,
  pendingAccessAction,
  validPatientSession,
  type PendingAccessAction,
} from "../Patients/patientAccess";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import {
  closeManageRoute,
  closePublicRoutes,
  consentRouteToken,
  invalidPublicRoute,
  manageRouteToken,
  marketingRouteToken,
} from "../Patients/navigation";
import LogoMark from "./LogoMark.vue";
import { useIdentityPreview } from "./useIdentityPreview";

const preview = useIdentityPreview();
const { activePractice, setMode } = preview;
const { toast, ack, showAck, dismissToast, acknowledge } = useOperationFeedback();
const focusedConsent = computed(() => consentRouteToken.value);
const focusedMarketing = computed(() => marketingRouteToken.value);
const focusedManage = computed(() => manageRouteToken.value);
const focusedRoute = computed(() =>
  Boolean(
    invalidPublicRoute.value ||
      focusedConsent.value ||
      focusedMarketing.value ||
      focusedManage.value,
  ),
);

const bookingOpen = ref(false);
const accessOpen = ref(false);
const accessRequest = ref<PendingAccessAction | null>(null);
const manageOpen = ref(false);
const manageToken = ref("");
const managePanel = ref<HTMLElement | null>(null);
const marketingOpen = ref(false);
let reopenManageAfterAck = false;
let manageAckToken = "";

const emailHref = computed(() =>
  activePractice.value.email.trim() ? `mailto:${activePractice.value.email.trim()}` : "",
);
const phoneHref = computed(() => {
  const phone = activePractice.value.phone.trim();
  return phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : "";
});

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const publicHours = computed(() => {
  const week = practiceWeek(activePractice.value.id);
  if (JSON.stringify(week) === JSON.stringify(defaultWeek())) {
    return "";
  }
  const groups: { days: string[]; ranges: { start: number; end: number }[] }[] = [];
  week.forEach((ranges, index) => {
    const previous = groups[groups.length - 1];
    if (previous && JSON.stringify(previous.ranges) === JSON.stringify(ranges)) {
      previous.days.push(WEEKDAY_NAMES[index]!);
    } else {
      groups.push({ days: [WEEKDAY_NAMES[index]!], ranges: ranges.map((range) => ({ ...range })) });
    }
  });
  return groups
    .map((group) => {
      const dayLabel =
        group.days.length === 1
          ? group.days[0]!
          : `${group.days[0]} a ${group.days[group.days.length - 1]}`;
      if (!group.ranges.length) {
        return `${dayLabel}: cerrado`;
      }
      return `${dayLabel}: ${group.ranges
        .map((range) => `${clockLabel(range.start)}–${clockLabel(range.end)}`)
        .join(", ")}`;
    })
    .join(" · ");
});

function focusBookingSection(): void {
  void nextTick(() => document.getElementById("public-booking-section")?.focus());
}

function openBooking(): void {
  accessRequest.value = null;
  if (validPatientSession()) {
    accessOpen.value = false;
    bookingOpen.value = true;
    focusBookingSection();
    return;
  }
  accessOpen.value = true;
}

function closeBooking(): void {
  bookingOpen.value = false;
  void nextTick(() => {
    void nextTick(() => document.getElementById("public-booking-button")?.focus());
  });
}

function closeAccess(): void {
  accessOpen.value = false;
  accessRequest.value = null;
  void nextTick(() => {
    void nextTick(() => document.getElementById("public-booking-button")?.focus());
  });
}

function continueToBooking(): void {
  accessOpen.value = false;
  accessRequest.value = null;
  bookingOpen.value = true;
  focusBookingSection();
}

function onAccessResetComplete(): void {
  accessOpen.value = false;
  accessRequest.value = null;
  showAck({
    title: "Contraseña actualizada",
    message: "Tu contraseña fue actualizada. Inicia sesión con la nueva contraseña.",
  });
}

function signOutPatient(): void {
  logoutPatientSession();
  void nextTick(() => document.getElementById("public-booking-button")?.focus());
}

function focusManageContent(): void {
  void nextTick(() => {
    void nextTick(() => {
      const panel = managePanel.value;
      const target =
        panel?.querySelector<HTMLElement>('[data-testid="manage-summary"]') ??
        panel?.querySelector<HTMLElement>('[data-testid="manage-not-found"]') ??
        panel;
      target?.focus();
    });
  });
}

watch(
  focusedManage,
  (token) => {
    if (manageAckToken && token !== manageAckToken) {
      manageAckToken = "";
      reopenManageAfterAck = false;
      acknowledge();
    }
    if (token) {
      if (manageToken.value !== token) {
        manageToken.value = token;
      }
      manageOpen.value = true;
      focusManageContent();
    } else {
      manageOpen.value = false;
      manageToken.value = "";
    }
  },
  { immediate: true, flush: "sync" },
);

function closeManage(): void {
  manageOpen.value = false;
  manageToken.value = "";
  manageAckToken = "";
  reopenManageAfterAck = false;
  closeManageRoute();
  void nextTick(() => {
    void nextTick(() => document.getElementById("public-booking-button")?.focus());
  });
}

function onManageAcknowledge(payload: { title: string; message: string }): void {
  manageAckToken = manageToken.value;
  manageOpen.value = false;
  reopenManageAfterAck = true;
  showAck({ title: payload.title, message: payload.message });
}

function acknowledgeOperation(): void {
  const expectedToken = manageAckToken;
  const shouldReopen =
    reopenManageAfterAck &&
    Boolean(expectedToken) &&
    focusedManage.value === expectedToken;
  manageAckToken = "";
  reopenManageAfterAck = false;
  acknowledge();
  if (shouldReopen) {
    manageOpen.value = true;
    focusManageContent();
  }
}

function openMarketing(): void {
  marketingOpen.value = true;
}

function closeMarketing(): void {
  marketingOpen.value = false;
}

function returnToPublicLanding(): void {
  closePublicRoutes();
  void nextTick(() => {
    void nextTick(() => document.getElementById("public-booking-button")?.focus());
  });
}

watch(focusedRoute, (focused) => {
  if (!focused) {
    return;
  }
  marketingOpen.value = false;
  bookingOpen.value = false;
  accessOpen.value = false;
  accessRequest.value = null;
  logoutPatientSession();
});

watch(
  pendingAccessAction,
  (action) => {
    if (!action) {
      return;
    }
    accessRequest.value = action;
    pendingAccessAction.value = null;
    bookingOpen.value = false;
    accessOpen.value = true;
  },
  { immediate: true },
);

watch(
  () => activePractice.value.id,
  () => {
    logoutPatientSession();
    accessOpen.value = false;
    accessRequest.value = null;
    bookingOpen.value = false;
  },
);

watch(invalidPublicRoute, (invalid) => {
  if (!invalid) {
    return;
  }
  if (manageAckToken) {
    manageAckToken = "";
    reopenManageAfterAck = false;
    acknowledge();
  }
  manageOpen.value = false;
  manageToken.value = "";
  reopenManageAfterAck = false;
});

function leavePublic(): void {
  closePublicRoutes();
  logoutPatientSession();
  accessOpen.value = false;
  accessRequest.value = null;
  bookingOpen.value = false;
  setMode("intranet");
}

onBeforeUnmount(() => {
  logoutPatientSession();
});
</script>

<template>
  <div class="min-h-dvh bg-canvas text-ink">
    <header class="sticky top-0 z-20 border-b border-line bg-surface">
      <div class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7">
        <div v-if="!focusedRoute" class="flex min-w-0 items-center gap-3">
          <LogoMark
            :logo="activePractice.logo"
            :dark-logo="activePractice.darkLogo"
            :name="activePractice.displayName"
            size="lg"
            test-id="public-logo"
          />
          <p data-testid="public-practice-name" class="min-w-0 truncate text-base font-semibold text-ink">
            {{ activePractice.displayName }}
          </p>
        </div>
        <div class="ml-auto flex items-center gap-2">
          <nav
            v-if="!focusedRoute && !bookingOpen"
            aria-label="Navegación pública de la consulta"
            class="hidden items-center gap-3 text-sm sm:flex"
          >
            <a href="#public-contact" class="text-muted hover:text-ink">Contacto</a>
          </nav>
          <AppButton
            v-if="!focusedRoute && !bookingOpen && hasValidPatientSession"
            data-testid="patient-access-signout"
            variant="ghost"
            size="sm"
            @click="signOutPatient"
          >
            Cerrar sesión
          </AppButton>
          <ThemeToggle />
          <AppButton
            data-testid="public-back-intranet"
            variant="ghost"
            size="sm"
            @click="leavePublic"
          >
            Acceso profesionales
          </AppButton>
        </div>
      </div>
    </header>

    <main id="public-main" tabindex="-1" class="mx-auto max-w-5xl space-y-6 px-4 py-8 outline-none sm:px-7">
      <template v-if="focusedRoute">
        <section class="mx-auto max-w-2xl">
          <div
            v-if="invalidPublicRoute"
            data-testid="public-route-invalid"
            class="rounded-xl border border-line bg-surface p-5 shadow-sm"
          >
            <h1 class="text-xl font-bold tracking-tight text-ink">Enlace no válido</h1>
            <div class="mt-4">
              <AppButton
                data-testid="public-route-invalid-return"
                @click="returnToPublicLanding"
              >
                Volver al inicio
              </AppButton>
            </div>
          </div>
          <InvitationEnrollment
            v-else-if="focusedConsent"
            :direct-token="focusedConsent"
          />
          <MarketingPreferences
            v-else-if="focusedMarketing"
            :direct-token="focusedMarketing"
          />
          <div
            v-else
            data-testid="manage-focused-route"
            aria-label="Gestión de reserva"
          />
        </section>
      </template>

      <template v-else>
        <section
          v-show="bookingOpen"
          id="public-booking-section"
          tabindex="-1"
          aria-label="Reserva de hora en línea"
          class="outline-none"
        >
          <KeepAlive>
            <PublicBooking
              v-if="bookingOpen"
              :practice-id="activePractice.id"
              @close="closeBooking"
            />
          </KeepAlive>
        </section>

        <template v-if="!bookingOpen">
          <section class="mx-auto grid max-w-3xl gap-5">
            <div>
              <h1 class="text-3xl font-bold tracking-tight text-ink">Reserva tu hora</h1>
              <p
                v-if="activePractice.description.trim()"
                data-testid="public-description"
                class="mt-2 max-w-prose text-sm text-ink"
              >
                {{ activePractice.description }}
              </p>
              <div class="mt-5 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                <AppButton id="public-booking-button" data-testid="booking-button" @click="openBooking">
                  Reservar hora
                </AppButton>
              </div>
            </div>

            <section
              v-if="activePractice.email.trim() || activePractice.phone.trim() || publicHours"
              id="public-contact"
              class="rounded-xl border border-line bg-surface p-4 shadow-sm"
            >
              <h2 class="text-sm font-semibold text-ink">Contacto</h2>
              <ul class="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <li v-if="activePractice.email.trim()" class="flex items-start gap-2">
                  <Mail class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <a
                    :href="emailHref"
                    data-testid="public-email"
                    class="break-all text-primary underline underline-offset-2"
                  >
                    {{ activePractice.email }}
                  </a>
                </li>
                <li v-if="activePractice.phone.trim()" class="flex items-start gap-2">
                  <Phone class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <a
                    :href="phoneHref"
                    data-testid="public-phone"
                    class="text-primary underline underline-offset-2"
                  >
                    {{ activePractice.phone }}
                  </a>
                </li>
                <li v-if="publicHours" data-testid="public-hours" class="flex items-start gap-2 sm:col-span-2">
                  <Clock class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span class="text-ink">{{ publicHours }}</span>
                </li>
              </ul>
            </section>
          </section>
        </template>
      </template>
    </main>

    <footer class="border-t border-line bg-surface px-4 py-4 text-center text-xs text-muted sm:px-7">
      <div class="flex flex-col items-center gap-1">
        <p>
          <span>Servicio implementado por </span>
          <span class="px-1.5 py-0.5">
            <BrandMark class="text-sm" data-testid="public-wordmark" />
          </span>
        </p>
        <button
          v-if="!focusedRoute && !bookingOpen"
          type="button"
          data-testid="marketing-open"
          class="text-xs text-muted underline underline-offset-2 hover:text-ink"
          @click="openMarketing"
        >
          Preferencias de marketing
        </button>
      </div>
    </footer>

    <AppModal
      :open="manageOpen"
      title="Gestionar mi reserva"
      size="wide"
      bounded
      @close="closeManage"
    >
      <div ref="managePanel" data-testid="manage-panel" class="grid gap-3 text-sm">
        <PatientAppointmentManager
          v-if="manageToken"
          :key="manageToken"
          :token="manageToken"
          @acknowledge="onManageAcknowledge"
        />
      </div>
    </AppModal>

    <AppModal
      :open="marketingOpen"
      title="Preferencias de marketing y baja"
      @close="closeMarketing"
    >
      <MarketingPreferences embedded />
    </AppModal>

    <PatientAccessDialog
      :open="accessOpen"
      :practice-id="activePractice.id"
      :practice-name="activePractice.displayName"
      :request="accessRequest"
      @close="closeAccess"
      @guest="continueToBooking"
      @authenticated="continueToBooking"
      @reset-complete="onAccessResetComplete"
    />

    <AppOperationFeedback
      :toast="toast"
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledgeOperation"
    />
  </div>
</template>
