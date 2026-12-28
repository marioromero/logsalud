<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { Clock, Mail, Phone } from "lucide-vue-next";
import AppButton from "../../Components/AppButton.vue";
import AppModal from "../../Components/AppModal.vue";
import BrandMark from "../../Components/BrandMark.vue";
import ThemeToggle from "../../Components/ThemeToggle.vue";
import PatientAppointmentManager from "../Agenda/PatientAppointmentManager.vue";
import PublicBooking from "../Agenda/PublicBooking.vue";
import { createMockAgendaAdapter } from "../Agenda/appointments";
import type { PatientAppointmentView } from "../Shared/agenda";
import { WEEKDAY_NAMES, defaultWeek, practiceWeek } from "../Agenda/weekly";
import InvitationEnrollment from "../Patients/InvitationEnrollment.vue";
import MarketingPreferences from "../Patients/MarketingPreferences.vue";
import { closePublicRoutes, consentRouteToken, marketingRouteToken } from "../Patients/navigation";
import LogoMark from "./LogoMark.vue";
import { useIdentityPreview } from "./useIdentityPreview";

const preview = useIdentityPreview();
const { activePractice, setMode } = preview;
const manageAdapter = createMockAgendaAdapter();
const focusedConsent = computed(() => consentRouteToken.value);
const focusedMarketing = computed(() => marketingRouteToken.value);
const focusedRoute = computed(() => Boolean(focusedConsent.value || focusedMarketing.value));

const bookingOpen = ref(false);
const manageOpen = ref(false);
const manageToken = ref("");
const manageTokenInput = ref("");
const manageTokenError = ref("");
const managePanel = ref<HTMLElement | null>(null);
const marketingOpen = ref(false);
const managedUpdate = ref<{
  token: string;
  appointment: PatientAppointmentView;
  nonce: number;
} | null>(null);
let managedUpdateNonce = 0;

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

function openBooking(): void {
  bookingOpen.value = true;
  void nextTick(() => document.getElementById("public-booking-section")?.focus());
}

function closeBooking(): void {
  bookingOpen.value = false;
  void nextTick(() => document.getElementById("public-booking-button")?.focus());
}

function focusManageEntry(): void {
  void nextTick(() => {
    void nextTick(() => {
      managePanel.value
        ?.querySelector<HTMLElement>('[data-testid="manage-token-input"]')
        ?.focus();
    });
  });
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

function openManage(prefill?: string): void {
  manageTokenError.value = "";
  if (typeof prefill === "string" && prefill.trim()) {
    manageTokenInput.value = "";
    manageToken.value = prefill.trim();
    manageOpen.value = true;
    focusManageContent();
  } else {
    manageTokenInput.value = "";
    manageToken.value = "";
    manageOpen.value = true;
    focusManageEntry();
  }
}

function closeManage(): void {
  manageOpen.value = false;
  manageToken.value = "";
  manageTokenInput.value = "";
  manageTokenError.value = "";
}

function backToManageEntry(): void {
  manageToken.value = "";
  manageTokenInput.value = "";
  manageTokenError.value = "";
  focusManageEntry();
}

function onManagedAppointmentUpdated(payload: {
  token: string;
  appointment: PatientAppointmentView;
}): void {
  managedUpdateNonce += 1;
  managedUpdate.value = {
    token: payload.token,
    appointment: payload.appointment,
    nonce: managedUpdateNonce,
  };
}

function submitManageToken(): void {
  const token = manageTokenInput.value.trim();
  if (!token) {
    manageTokenError.value = "Ingresa el código de gestión de tu reserva.";
    focusManageEntry();
    return;
  }
  const result = manageAdapter.patientView(token, new Date());
  if (result.status !== "valid") {
    manageToken.value = "";
    manageTokenError.value = result.message;
    focusManageEntry();
    return;
  }
  manageTokenError.value = "";
  manageToken.value = token;
  focusManageContent();
}

function openMarketing(): void {
  marketingOpen.value = true;
}

function closeMarketing(): void {
  marketingOpen.value = false;
}

function leavePublic(): void {
  closePublicRoutes();
  setMode("intranet");
}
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
          <InvitationEnrollment
            v-if="focusedConsent"
            :direct-token="focusedConsent"
          />
          <MarketingPreferences
            v-else
            :direct-token="focusedMarketing"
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
              :managed-update="managedUpdate"
              @close="closeBooking"
              @manage="openManage"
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
                <AppButton data-testid="manage-booking-button" variant="secondary" @click="openManage()">
                  Gestionar mi reserva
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
      @close="closeManage"
    >
      <div ref="managePanel" data-testid="manage-panel" class="grid gap-3 text-sm">
        <template v-if="!manageToken">
          <form class="flex flex-wrap items-end gap-2" @submit.prevent="submitManageToken">
            <label class="min-w-0 flex-1 text-sm font-medium text-ink">
              Código de gestión
              <input
                id="manage-token-input"
                v-model="manageTokenInput"
                data-testid="manage-token-input"
                type="text"
                autocomplete="off"
                :aria-invalid="manageTokenError ? 'true' : undefined"
                :aria-describedby="manageTokenError ? 'manage-token-error' : undefined"
                class="field mt-1.5"
              />
            </label>
            <AppButton data-testid="manage-token-open" type="submit" size="sm">
              Abrir gestión
            </AppButton>
          </form>
          <p
            v-if="manageTokenError"
            id="manage-token-error"
            data-testid="manage-token-error"
            role="alert"
            class="text-xs text-[var(--color-danger)]"
          >
            {{ manageTokenError }}
          </p>
        </template>
        <PatientAppointmentManager
          v-else
          :key="manageToken"
          :token="manageToken"
          @updated="onManagedAppointmentUpdated"
          @change-token="backToManageEntry"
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
  </div>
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
