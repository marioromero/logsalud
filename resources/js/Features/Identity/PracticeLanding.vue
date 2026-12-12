<script setup lang="ts">
import { ref } from "vue";
import { Clock, Mail, Phone } from "lucide-vue-next";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppModal from "../../Components/AppModal.vue";
import BrandMark from "../../Components/BrandMark.vue";
import ThemeToggle from "../../Components/ThemeToggle.vue";
import LogoMark from "./LogoMark.vue";
import { useIdentityPreview } from "./useIdentityPreview";

const preview = useIdentityPreview();
const { activePractice, setMode } = preview;

const bookingOpen = ref(false);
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
          <nav aria-label="Navegación pública de la práctica" class="hidden items-center gap-3 text-sm sm:flex">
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
            Portada pública de una sola práctica
          </p>
          <h1 class="mt-2 text-3xl font-bold tracking-tight text-ink">
            {{ activePractice.displayName }}
          </h1>
          <p class="mt-2 max-w-prose text-sm text-ink">{{ activePractice.description }}</p>
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <AppButton data-testid="booking-button" @click="bookingOpen = true">
              Reservar hora
            </AppButton>
            <span class="text-xs text-muted">Reserva en línea: próximamente.</span>
          </div>
          <p data-testid="booking-placeholder" class="mt-3 rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-muted">
            La reserva de horas estará disponible próximamente. No se envían solicitudes ni se
            confirman citas.
          </p>
        </div>

        <AppCard id="public-contact" title="Contacto de la práctica" accent="secondary">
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
            Esta portada representa solo a la práctica; la marca LogSalud aparece como proveedor
            del servicio.
          </p>
        </AppCard>
      </section>

      <section class="grid gap-3 sm:grid-cols-2">
        <AppCard title="Atención presencial" caption="Contenido de la práctica.">
          <p class="text-sm text-ink">
            Evaluación, tratamiento y seguimiento kinésico ambulatorio.
          </p>
        </AppCard>
        <AppCard title="Reservas en línea" caption="Atención con reserva previa.">
          <p class="text-sm text-ink" data-testid="public-module-status">
            Reservas y pagos en línea: próximamente.
          </p>
        </AppCard>
      </section>
    </main>

    <footer class="border-t border-line bg-surface px-4 py-4 text-center text-xs text-muted sm:px-7">
      <span>Servicio implementado por </span>
      <span class="px-1.5 py-0.5">
        <BrandMark class="text-sm" data-testid="public-wordmark" />
      </span>
    </footer>

    <AppModal
      :open="bookingOpen"
      title="Reserva en línea"
      description="Las reservas en línea estarán disponibles próximamente."
      @close="bookingOpen = false"
    >
      <p class="text-sm text-ink">
        La reserva en línea aún no está disponible. Esta acción no envía datos ni confirma citas.
      </p>
      <template #actions>
        <AppButton data-testid="booking-close" @click="bookingOpen = false">Entendido</AppButton>
      </template>
    </AppModal>
  </div>
</template>
