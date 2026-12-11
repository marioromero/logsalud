<script setup lang="ts">
import { ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import type { PracticeIdentity } from "../Shared/identity";
import IdentitySettingsForm from "./IdentitySettingsForm.vue";

defineProps<{ practice: PracticeIdentity }>();
const emit = defineEmits<{
  (event: "done"): void;
  (event: "preview", colors: { primary: string; secondary: string }): void;
}>();

const step = ref<1 | 2>(1);
const saved = ref(false);

function onSaved(): void {
  saved.value = true;
}
</script>

<template>
  <section class="space-y-4">
    <header>
      <p class="text-xs font-semibold uppercase tracking-wide text-primary">Primer inicio</p>
      <h1 data-testid="setup-title" class="mt-1 text-2xl font-bold tracking-tight text-ink">
        Configuración inicial de la práctica
      </h1>
      <p class="mt-1 text-sm text-muted">
        La práctica fue aprovisionada previamente. Complete su identidad visible antes de usar la
        intranet sintética.
      </p>
    </header>

    <template v-if="step === 1">
      <AppCard
        title="Práctica aprovisionada"
        accent="primary"
        caption="No hay autoservicio de alta ni creación de una segunda práctica desde este asistente."
      >
        <dl class="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-xs text-muted">Nombre registrado</dt>
            <dd class="font-medium text-ink">{{ practice.displayName }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Identificador</dt>
            <dd class="font-mono text-xs text-ink">{{ practice.slug }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Plan</dt>
            <dd class="text-ink">{{ practice.plan }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Aprovisionada</dt>
            <dd class="text-ink">{{ practice.provisionedOn }}</dd>
          </div>
        </dl>
        <p class="mt-3 text-xs text-muted" data-testid="setup-note">
          Al continuar podrá definir nombre visible, descripción, contacto, logo y dos colores de
          marca. Todos los datos son sintéticos y locales.
        </p>
      </AppCard>
      <AppButton data-testid="setup-continue" @click="step = 2">
        Continuar a identidad y contacto
      </AppButton>
    </template>

    <template v-else>
      <AppAlert v-if="saved" data-testid="setup-saved" title="Configuración inicial guardada" tone="success">
        La identidad sintética ya se aplica en la intranet y en la portada pública de esta práctica.
      </AppAlert>
      <IdentitySettingsForm
        :practice="practice"
        mode="setup"
        @saved="onSaved"
        @preview="emit('preview', $event)"
      />
      <AppButton v-if="saved" data-testid="setup-finish" @click="emit('done')">
        Ir al resumen de la práctica
      </AppButton>
    </template>
  </section>
</template>
