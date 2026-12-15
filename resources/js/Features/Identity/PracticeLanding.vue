<script setup lang="ts">
import { nextTick, ref } from "vue";
import { Clock, Mail, Phone } from "lucide-vue-next";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import BrandMark from "../../Components/BrandMark.vue";
import ThemeToggle from "../../Components/ThemeToggle.vue";
import PublicBooking from "../Agenda/PublicBooking.vue";
import InvitationEnrollment from "../Patients/InvitationEnrollment.vue";
import MarketingPreferences from "../Patients/MarketingPreferences.vue";
import LogoMark from "./LogoMark.vue";
import { useIdentityPreview } from "./useIdentityPreview";

const preview = useIdentityPreview();
const { activePractice, setMode } = preview;

const bookingOpen = ref(false);

function openBooking(): void {
  bookingOpen.value = true;
  void nextTick(() => {
    const section = document.getElementById("public-booking-section");
    section?.scrollIntoView({ block: "start" });
    section?.focus();
  });
}

function closeBooking(): void {
  bookingOpen.value = false;
  void nextTick(() => document.getElementById("public-booking-button")?.focus());
}
</script>

<template>
  <div class="min-h-dvh bg-canvas text-ink">
    <header class="sticky top-0 z-20 border-b border-line bg-surface">
      <div class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7">
        <div class="flex min-w-0 items-center gap-3">
          <LogoMark
            :logo="activePractice.logo"
            :dark-logo="activePractice.darkLogo"
            :name="activePractice.displayName"
            size="lg"
            test-id="public-logo"
          />
          <div class="min-w-0">
            <p data-testid="public-practice-name" class="truncate text-base font-semibold text-ink">
              {{ activePractice.displayName }}
            </p>
            <p class="truncate text-xs text-muted">Atención profesional</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <nav aria-label="Navegación pública de la consulta" class="hidden items-center gap-3 text-sm sm:flex">
            <a href="#public-main" class="font-medium text-primary" aria-current="page">Inicio</a>
            <a href="#public-contact" class="text-muted hover:text-ink">Contacto</a>
          </nav>
          <ThemeToggle />
          <AppButton data-testid="public-back-intranet" variant="ghost" size="sm" @click="setMode('intranet')">
            Ir a la intranet
          </AppButton>
        </div>
      </div>
    </header>

    <main id="public-main" tabindex="-1" class="mx-auto max-w-5xl space-y-6 px-4 py-8 outline-none sm:px-7">
      <section class="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div class="rounded-xl border border-line bg-surface p-5 shadow-sm practice-accent-top">
          <p class="text-xs font-semibold uppercase tracking-wide text-primary">
            Portada pública de una sola consulta
          </p>
          <h1 class="mt-2 text-3xl font-bold tracking-tight text-ink">
            {{ activePractice.displayName }}
          </h1>
          <p class="mt-2 max-w-prose text-sm text-ink">{{ activePractice.description }}</p>
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <AppButton id="public-booking-button" data-testid="booking-button" @click="openBooking">
              Reservar hora
            </AppButton>
            <span class="text-xs text-muted">Reserva en línea con confirmación inmediata.</span>
          </div>
          <p data-testid="booking-availability-note" class="mt-3 rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-muted">
            Elige profesional, tratamiento, modalidad, fecha y horario. La reserva se confirma de
            inmediato si el cupo sigue disponible; sin datos clínicos ni pagos en línea.
          </p>
        </div>

        <AppCard id="public-contact" title="Contacto de la consulta" accent="secondary">
          <ul class="space-y-3 text-sm">
            <li class="flex items-start gap-2">
              <Mail class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span class="block text-xs text-muted">Correo</span>
                <span data-testid="public-email" class="break-all text-ink">{{ activePractice.email }}</span>
              </span>
            </li>
            <li class="flex items-start gap-2">
              <Phone class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span class="block text-xs text-muted">Teléfono</span>
                <span data-testid="public-phone" class="text-ink">{{ activePractice.phone }}</span>
              </span>
            </li>
            <li class="flex items-start gap-2">
              <Clock class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span class="block text-xs text-muted">Horario</span>
                <span class="text-ink">Lunes a viernes, 08:00–19:00</span>
              </span>
            </li>
          </ul>
          <p class="mt-3 text-xs text-muted">
            Esta portada representa solo a la consulta; la marca LogSalud aparece como proveedor
            del servicio.
          </p>
        </AppCard>
      </section>

      <section class="grid gap-3 sm:grid-cols-2">
        <AppCard title="Atención presencial" caption="Contenido de la consulta.">
          <p class="text-sm text-ink">
            Evaluación, tratamiento y seguimiento kinésico ambulatorio.
          </p>
        </AppCard>
        <AppCard title="Reservas en línea" caption="Atención con reserva previa.">
          <p class="text-sm text-ink" data-testid="public-module-status">
            Reservas en línea disponibles. Pagos en línea: próximamente.
          </p>
        </AppCard>
      </section>

      <section
        v-if="bookingOpen"
        id="public-booking-section"
        tabindex="-1"
        aria-label="Reserva de hora en línea"
        class="outline-none"
      >
        <PublicBooking :practice-id="activePractice.id" @close="closeBooking" />
      </section>

      <section id="public-enrollment" aria-label="Enrolamiento de paciente">
        <InvitationEnrollment />
      </section>

      <section id="public-marketing" aria-label="Preferencias de marketing y baja">
        <MarketingPreferences />
      </section>
    </main>

    <footer class="border-t border-line bg-surface px-4 py-4 text-center text-xs text-muted sm:px-7">
      <span>Servicio implementado por </span>
      <span class="px-1.5 py-0.5">
        <BrandMark class="text-sm" data-testid="public-wordmark" />
      </span>
    </footer>
  </div>
</template>
