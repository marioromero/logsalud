<script setup lang="ts">
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppField from "../../Components/AppField.vue";
import BrandMark from "../../Components/BrandMark.vue";
import { isQaMode } from "./qa";
import { useIdentityPreview } from "./useIdentityPreview";

const qaMode = isQaMode();
const preview = useIdentityPreview();
const {
  form,
  signIn,
  signInError,
  signInLoading,
  logoutNotice,
  recoveredNotice,
  sessionState,
  expiredMessage,
  recoverSession,
  setMode,
} = preview;
</script>

<template>
  <main class="mx-auto max-w-3xl px-4 py-10 sm:px-7">
    <section v-if="sessionState === 'expired'" class="space-y-4">
      <h1 class="text-2xl font-bold tracking-tight text-ink">Sesión expirada</h1>
      <AppAlert
        data-testid="session-expired"
        title="La sesión expiró"
        tone="danger"
        role="alert"
      >
        {{ expiredMessage }}
      </AppAlert>
      <div class="flex flex-wrap gap-2">
        <AppButton data-testid="session-recover" @click="recoverSession">
          Volver a iniciar sesión
        </AppButton>
        <AppButton variant="ghost" data-testid="expired-public" @click="setMode('public')">
          Ver práctica pública
        </AppButton>
      </div>
    </section>

    <section v-else class="space-y-5">
      <header>
        <p class="text-xs font-semibold uppercase tracking-wide text-primary">Acceso del personal</p>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-ink">Ingreso a la intranet</h1>
        <p class="mt-1 text-sm text-muted">
          {{
            qaMode
              ? "Práctica aprovisionada de demostración. No existe autenticación real, correo ni recuperación de contraseña."
              : "Acceso del personal de la práctica."
          }}
        </p>
      </header>

      <AppAlert v-if="logoutNotice" data-testid="signin-signed-out" title="Sesión cerrada" tone="success">
        {{ logoutNotice }}
      </AppAlert>
      <AppAlert v-if="recoveredNotice" data-testid="signin-recovered" title="Sesión recuperable" tone="info">
        Ingrese nuevamente con sus credenciales para continuar.
      </AppAlert>
      <AppAlert v-if="signInError" data-testid="signin-error" title="No fue posible ingresar" tone="danger" role="alert">
        {{ signInError }}
      </AppAlert>

      <AppCard v-if="qaMode" title="Credenciales de demostración" accent="primary">
        <div class="grid gap-2 text-sm sm:grid-cols-2">
          <p><span class="font-medium text-ink">Administrador:</span> admin / demo-admin</p>
          <p><span class="font-medium text-ink">Profesional:</span> pro / demo-pro</p>
          <p><span class="font-medium text-ink">Doble rol:</span> dual / demo-dual</p>
          <p><span class="font-medium text-ink">Segunda práctica:</span> norte / demo-norte</p>
        </div>
        <p class="mt-2 text-xs text-muted">
          Cuentas ficticias de vista previa; no corresponden a personas ni prácticas reales.
        </p>
      </AppCard>

      <form class="space-y-4 rounded-xl border border-line bg-surface p-4 shadow-sm" @submit.prevent="signIn">
        <AppField
          id="signin-username"
          v-model="form.username"
          label="Usuario"
          autocomplete="username"
          :placeholder="qaMode ? 'admin' : ''"
          required
        />
        <AppField
          id="signin-password"
          v-model="form.password"
          label="Contraseña"
          type="password"
          autocomplete="current-password"
          :placeholder="qaMode ? 'demo-admin' : ''"
          required
        />
        <div class="flex flex-wrap items-center gap-2">
          <AppButton type="submit" data-testid="signin-submit" :loading="signInLoading">
            Ingresar
          </AppButton>
          <AppButton variant="ghost" data-testid="signin-public" @click="setMode('public')">
            Ver práctica pública
          </AppButton>
        </div>
      </form>

      <footer class="pt-2 text-center text-xs text-muted">
        <span>Servicio implementado por </span>
        <span class="px-1.5 py-0.5">
          <BrandMark class="text-sm" data-testid="signin-wordmark" />
        </span>
      </footer>
    </section>
  </main>
</template>
