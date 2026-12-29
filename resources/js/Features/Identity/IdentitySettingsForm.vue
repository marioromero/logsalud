<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { contrastRatio, deriveBrand, isHexColor } from "../../Composables/useBrand";
import { useTheme } from "../../Composables/useTheme";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import ColorField from "../../Components/ColorField.vue";
import FileField, { type FileSelection } from "../../Components/FileField.vue";
import FormSection from "../../Components/FormSection.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import type { IdentitySettingsInput, PracticeIdentity } from "../Shared/identity";
import { validateIdentityInput } from "./adapters";
import { LOGO_FORMAT_HINT, toFileSelection, toLogoAsset } from "./logo";
import { useIdentityPreview } from "./useIdentityPreview";

const props = defineProps<{
  practice: PracticeIdentity;
  mode: "setup" | "settings";
}>();

const emit = defineEmits<{
  (event: "saved", practice: PracticeIdentity): void;
  (event: "preview", colors: { primary: string; secondary: string }): void;
}>();

const preview = useIdentityPreview();
const { theme } = useTheme();

const draft = reactive({
  displayName: "",
  description: "",
  email: "",
  phone: "",
  primaryColor: "#396c91",
  secondaryColor: "#a94f39",
  logo: null as FileSelection | null,
  darkLogo: null as FileSelection | null,
});

const errors = ref<Partial<Record<keyof IdentitySettingsInput, string>>>({});
const saveError = ref("");
const editOpen = ref(false);
const { ack, showAck, dismissToast, acknowledge } = useOperationFeedback();
const logoError = ref<string | null>(null);
const darkLogoError = ref<string | null>(null);

function syncFromPractice(practice: PracticeIdentity): void {
  draft.displayName = practice.displayName;
  draft.description = practice.description;
  draft.email = practice.email;
  draft.phone = practice.phone;
  draft.primaryColor = practice.primaryColor;
  draft.secondaryColor = practice.secondaryColor;
  draft.logo = toFileSelection(practice.logo);
  draft.darkLogo = toFileSelection(practice.darkLogo);
  logoError.value = null;
  darkLogoError.value = null;
}

watch(() => props.practice, syncFromPractice, { immediate: true });

watch(
  [() => draft.primaryColor, () => draft.secondaryColor],
  ([primary, secondary]) => {
    if (isHexColor(primary) && isHexColor(secondary)) {
      emit("preview", { primary, secondary });
    }
  },
);

const tokens = computed(() =>
  deriveBrand(
    { primary: draft.primaryColor, secondary: draft.secondaryColor },
    theme.value,
  ),
);

const contrast = computed(() => contrastRatio(tokens.value.primary, tokens.value.surface));
const previewLogo = computed<FileSelection | null>(() =>
  theme.value === "dark" && draft.darkLogo ? draft.darkLogo : draft.logo,
);

const ratios = [
  {
    id: "5x2",
    label: "Horizontal 5:2",
    caption: "Recomendado 1000×400 px · caja máxima 240 px",
    boxClass: "aspect-[5/2] w-full max-w-[240px]",
  },
  {
    id: "square",
    label: "Cuadrado 1:1",
    caption: "Sin recorte ni deformación · caja máxima 120 px",
    boxClass: "aspect-square w-full max-w-[120px]",
  },
  {
    id: "vertical",
    label: "Vertical 2:3",
    caption: "Contenido proporcional · caja máxima 96 px",
    boxClass: "aspect-[2/3] w-full max-w-[96px]",
  },
];

function clearLogo(): void {
  draft.logo = null;
  logoError.value = null;
}

function clearDarkLogo(): void {
  draft.darkLogo = null;
  darkLogoError.value = null;
}

function openEdit(): void {
  syncFromPractice(props.practice);
  errors.value = {};
  saveError.value = "";
  editOpen.value = true;
}

function cancelEdit(): void {
  syncFromPractice(props.practice);
  errors.value = {};
  saveError.value = "";
  editOpen.value = false;
  emit("preview", {
    primary: props.practice.primaryColor,
    secondary: props.practice.secondaryColor,
  });
}

function submit(): void {
  saveError.value = "";

  if (logoError.value || darkLogoError.value) {
    // Never persist silently over a rejected replacement.
    saveError.value = "Corrija la selección de logo antes de guardar los cambios.";
    return;
  }

  const input: IdentitySettingsInput = {
    displayName: draft.displayName,
    description: draft.description,
    email: draft.email,
    phone: draft.phone,
    primaryColor: draft.primaryColor,
    secondaryColor: draft.secondaryColor,
    logo: draft.logo ? toLogoAsset(draft.logo) : null,
    darkLogo: draft.darkLogo ? toLogoAsset(draft.darkLogo) : null,
  };

  errors.value = validateIdentityInput(input);

  if (Object.keys(errors.value).length > 0) {
    return;
  }

  const result = preview.savePractice(input);
  if (result.status === "valid") {
    emit("saved", result.data);
    if (props.mode === "settings") {
      editOpen.value = false;
      showAck({ title: "Cambios guardados", message: "Cambios guardados." });
    }
    return;
  }
  if (result.status === "invalid") {
    if (result.field) {
      errors.value = { ...errors.value, [result.field]: result.message };
    } else {
      saveError.value = result.message;
    }
    return;
  }
  saveError.value =
    result.status === "loading" ? "Guardando…" : result.message;
}
</script>

<template>
  <div class="space-y-4">
    <AppCard
      data-testid="identity-metadata"
      :title="mode === 'setup' ? 'Consulta aprovisionada' : 'Datos de la consulta'"
      :accent="mode === 'setup' ? 'primary' : 'none'"
    >
      <dl class="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt class="text-xs text-muted">Consulta</dt>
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
    </AppCard>

    <template v-if="mode === 'setup'">
      <form class="space-y-4" @submit.prevent="submit">
        <FormSection legend="Identidad y contacto" step="Paso 2">
          <AppField
            id="identity-name"
            v-model="draft.displayName"
            label="Nombre visible"
            :error="errors.displayName"
            required
          />
          <AppField
            id="identity-description"
            v-model="draft.description"
            label="Descripción"
            multiline
          />
          <div class="grid gap-3 sm:grid-cols-2">
            <AppField
              id="identity-email"
              v-model="draft.email"
              label="Correo de contacto"
              type="email"
              autocomplete="email"
              :error="errors.email"
              required
            />
            <AppField
              id="identity-phone"
              v-model="draft.phone"
              label="Teléfono de contacto"
              type="tel"
              autocomplete="tel"
              :error="errors.phone"
              required
            />
          </div>
        </FormSection>

        <FormSection legend="Logo de la consulta">
          <FileField
            id="identity-logo"
            v-model="draft.logo"
            label="Archivo de logo"
            :help="LOGO_FORMAT_HINT"
            :error="logoError ?? ''"
            @validation="logoError = $event"
          />
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-xs text-muted">
              {{ draft.logo ? "Logo guardado." : "Sin logo: monograma neutro." }}
            </p>
            <AppButton
              v-if="draft.logo"
              variant="ghost"
              size="sm"
              data-testid="logo-clear"
              @click="clearLogo"
            >
              Quitar logo guardado
            </AppButton>
          </div>
          <div class="grid gap-4 sm:grid-cols-3">
            <figure v-for="ratio in ratios" :key="ratio.id" class="space-y-1">
              <figcaption class="text-xs font-medium text-ink">{{ ratio.label }}</figcaption>
              <div
                :data-testid="'logo-ratio-' + ratio.id"
                :data-ratio="ratio.id"
                class="flex items-center justify-center rounded-lg border border-dashed border-line p-1 tint-primary"
                :class="ratio.boxClass"
              >
                <img
                  v-if="previewLogo"
                  :src="previewLogo.dataUrl"
                  :data-testid="'logo-ratio-' + ratio.id + '-img'"
                  alt="Vista proporcional del logo"
                  class="max-h-full max-w-full object-contain"
                />
                <span v-else class="px-2 text-center text-xs text-primary">Sin logo</span>
              </div>
              <p class="text-xs text-muted">{{ ratio.caption }}</p>
            </figure>
          </div>

          <div class="space-y-2 rounded-lg border border-line p-3">
            <p class="text-sm font-medium text-ink">Logo para tema oscuro (opcional)</p>
            <FileField
              id="identity-dark-logo"
              v-model="draft.darkLogo"
              label="Archivo de logo para tema oscuro"
              :help="LOGO_FORMAT_HINT"
              :error="darkLogoError ?? ''"
              @validation="darkLogoError = $event"
            />
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-xs text-muted">
                {{ draft.darkLogo ? "Logo oscuro guardado." : "Sin logo oscuro: se usa el logo normal." }}
              </p>
              <AppButton
                v-if="draft.darkLogo"
                variant="ghost"
                size="sm"
                data-testid="dark-logo-clear"
                @click="clearDarkLogo"
              >
                Quitar logo oscuro
              </AppButton>
            </div>
          </div>
        </FormSection>

        <FormSection legend="Colores de la marca">
          <div class="grid gap-3 sm:grid-cols-2">
            <ColorField
              id="identity-primary"
              v-model="draft.primaryColor"
              label="Color primario"
              :error="errors.primaryColor"
            />
            <ColorField
              id="identity-secondary"
              v-model="draft.secondaryColor"
              label="Color secundario"
              :error="errors.secondaryColor"
            />
          </div>
          <div class="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-muted">
            <p data-testid="color-contrast">
              Contraste texto/fondo: {{ contrast.toFixed(2) }}:1 (mínimo 4.5:1).
            </p>
          </div>
        </FormSection>

        <div class="flex flex-wrap items-center gap-2">
          <AppButton type="submit" data-testid="settings-save">
            Guardar configuración inicial
          </AppButton>
        </div>
        <p v-if="saveError" data-testid="settings-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ saveError }}
        </p>
      </form>
    </template>

    <template v-else>
      <AppCard title="Identidad y contacto" data-testid="identity-settings-summary">
        <dl class="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-xs text-muted">Nombre visible</dt>
            <dd class="font-medium text-ink">{{ practice.displayName }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Correo de contacto</dt>
            <dd class="break-all text-ink">{{ practice.email }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Teléfono de contacto</dt>
            <dd class="text-ink">{{ practice.phone }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Logo</dt>
            <dd class="text-ink">{{ practice.logo || practice.darkLogo ? "Logo configurado." : "Sin logo: monograma neutro." }}</dd>
          </div>
          <div class="sm:col-span-2">
            <dt class="text-xs text-muted">Descripción</dt>
            <dd class="break-words text-ink">{{ practice.description || "Sin descripción." }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Color primario</dt>
            <dd class="font-mono text-xs text-ink" data-testid="settings-primary-value">{{ practice.primaryColor }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Color secundario</dt>
            <dd class="font-mono text-xs text-ink" data-testid="settings-secondary-value">{{ practice.secondaryColor }}</dd>
          </div>
        </dl>
        <div class="mt-3">
          <AppButton data-testid="settings-edit" variant="secondary" size="sm" @click="openEdit">
            Editar identidad y contacto
          </AppButton>
        </div>
      </AppCard>

      <AppModal
        :open="editOpen"
        title="Editar identidad y contacto"
        bounded
        @close="cancelEdit"
      >
        <form v-if="editOpen" id="identity-settings-form" class="space-y-4" @submit.prevent="submit">
          <FormSection legend="Identidad y contacto">
            <AppField
              id="identity-name"
              v-model="draft.displayName"
              label="Nombre visible"
              :error="errors.displayName"
              required
            />
            <AppField
              id="identity-description"
              v-model="draft.description"
              label="Descripción"
              multiline
            />
            <div class="grid gap-3 sm:grid-cols-2">
              <AppField
                id="identity-email"
                v-model="draft.email"
                label="Correo de contacto"
                type="email"
                autocomplete="email"
                :error="errors.email"
                required
              />
              <AppField
                id="identity-phone"
                v-model="draft.phone"
                label="Teléfono de contacto"
                type="tel"
                autocomplete="tel"
                :error="errors.phone"
                required
              />
            </div>
          </FormSection>

          <FormSection legend="Logo de la consulta">
            <FileField
              id="identity-logo"
              v-model="draft.logo"
              label="Archivo de logo"
              :help="LOGO_FORMAT_HINT"
              :error="logoError ?? ''"
              @validation="logoError = $event"
            />
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-xs text-muted">
                {{ draft.logo ? "Logo guardado." : "Sin logo: monograma neutro." }}
              </p>
              <AppButton
                v-if="draft.logo"
                variant="ghost"
                size="sm"
                data-testid="logo-clear"
                @click="clearLogo"
              >
                Quitar logo guardado
              </AppButton>
            </div>
            <div class="grid gap-4 sm:grid-cols-3">
              <figure v-for="ratio in ratios" :key="ratio.id" class="space-y-1">
                <figcaption class="text-xs font-medium text-ink">{{ ratio.label }}</figcaption>
                <div
                  :data-testid="'logo-ratio-' + ratio.id"
                  :data-ratio="ratio.id"
                  class="flex items-center justify-center rounded-lg border border-dashed border-line p-1 tint-primary"
                  :class="ratio.boxClass"
                >
                  <img
                    v-if="previewLogo"
                    :src="previewLogo.dataUrl"
                    :data-testid="'logo-ratio-' + ratio.id + '-img'"
                    alt="Vista proporcional del logo"
                    class="max-h-full max-w-full object-contain"
                  />
                  <span v-else class="px-2 text-center text-xs text-primary">Sin logo</span>
                </div>
                <p class="text-xs text-muted">{{ ratio.caption }}</p>
              </figure>
            </div>

            <div class="space-y-2 rounded-lg border border-line p-3">
              <p class="text-sm font-medium text-ink">Logo para tema oscuro (opcional)</p>
              <FileField
                id="identity-dark-logo"
                v-model="draft.darkLogo"
                label="Archivo de logo para tema oscuro"
                :help="LOGO_FORMAT_HINT"
                :error="darkLogoError ?? ''"
                @validation="darkLogoError = $event"
              />
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-xs text-muted">
                  {{ draft.darkLogo ? "Logo oscuro guardado." : "Sin logo oscuro: se usa el logo normal." }}
                </p>
                <AppButton
                  v-if="draft.darkLogo"
                  variant="ghost"
                  size="sm"
                  data-testid="dark-logo-clear"
                  @click="clearDarkLogo"
                >
                  Quitar logo oscuro
                </AppButton>
              </div>
            </div>
          </FormSection>

          <FormSection legend="Colores de la marca">
            <div class="grid gap-3 sm:grid-cols-2">
              <ColorField
                id="identity-primary"
                v-model="draft.primaryColor"
                label="Color primario"
                :error="errors.primaryColor"
              />
              <ColorField
                id="identity-secondary"
                v-model="draft.secondaryColor"
                label="Color secundario"
                :error="errors.secondaryColor"
              />
            </div>
            <div class="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-muted">
              <p data-testid="color-contrast">
                Contraste texto/fondo: {{ contrast.toFixed(2) }}:1 (mínimo 4.5:1).
              </p>
            </div>
          </FormSection>

          <p v-if="saveError" data-testid="settings-error" class="text-xs text-[var(--color-danger)]" role="alert">
            {{ saveError }}
          </p>
        </form>
        <template #actions>
          <AppButton
            variant="ghost"
            data-testid="settings-cancel"
            @click="cancelEdit"
          >
            Cancelar
          </AppButton>
          <AppButton type="submit" form="identity-settings-form" data-testid="settings-save">
            Guardar cambios
          </AppButton>
        </template>
      </AppModal>
    </template>

    <AppOperationFeedback :ack="ack" @dismiss-toast="dismissToast" @acknowledge="acknowledge" />
  </div>
</template>
