<script lang="ts">
/**
 * Shared file-selection contract and rules for the upload field.
 *
 * `FileField` is the single owner of the accepted MIME types and byte limit so
 * feature modules reuse these helpers instead of duplicating the rules.
 */
export interface FileSelection {
  name: string;
  mime: string;
  sizeBytes: number;
  dataUrl: string;
}

export const FILE_ALLOWED_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
export const FILE_MAX_BYTES = 2 * 1024 * 1024;

export function validateFileCandidate(file: { type: string; size: number }): string | null {
  if (!FILE_ALLOWED_MIMES.includes(file.type as (typeof FILE_ALLOWED_MIMES)[number])) {
    return "Formato no permitido. Use PNG, JPEG o WebP.";
  }
  if (file.size > FILE_MAX_BYTES) {
    return "El archivo supera el máximo de 2 MB.";
  }
  return null;
}

export function readFileSelection(file: File): Promise<FileSelection> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("No fue posible leer la imagen."));
        return;
      }
      resolve({
        name: file.name,
        mime: file.type,
        sizeBytes: file.size,
        dataUrl: reader.result,
      });
    };
    reader.onerror = () => reject(new Error("No fue posible leer la imagen."));
    reader.readAsDataURL(file);
  });
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { X } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    id: string;
    label: string;
    accept?: string;
    help?: string;
    error?: string;
    modelValue?: FileSelection | null;
  }>(),
  {
    accept: "image/png,image/jpeg,image/webp",
    help: "",
    error: "",
  },
);

const emit = defineEmits<{
  (event: "update:modelValue", value: FileSelection | null): void;
  (event: "validation", error: string | null): void;
}>();

const input = ref<HTMLInputElement | null>(null);
const internalSelection = ref<FileSelection | null>(null);
const localError = ref("");
let readToken = 0;

const isControlled = computed(() => props.modelValue !== undefined);
const activeSelection = computed<FileSelection | null>(() =>
  isControlled.value ? (props.modelValue ?? null) : internalSelection.value,
);

function releasePreview(): void {
  const current = internalSelection.value?.dataUrl;
  if (current?.startsWith("blob:")) {
    URL.revokeObjectURL(current);
  }
  internalSelection.value = null;
}

function resetInput(): void {
  if (input.value) {
    input.value.value = "";
  }
}

function clear(): void {
  readToken += 1;
  localError.value = "";
  resetInput();
  if (isControlled.value) {
    emit("update:modelValue", null);
    emit("validation", null);
    return;
  }
  releasePreview();
}

// An external clear (for example the parent's "Quitar logo guardado") must
// also cancel any in-flight read and drop the native input value.
watch(
  () => props.modelValue,
  (value) => {
    if (isControlled.value && !value) {
      readToken += 1;
      resetInput();
    }
  },
);

async function onChange(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  const token = ++readToken;
  localError.value = "";

  if (!file) {
    if (!isControlled.value) {
      releasePreview();
    }
    return;
  }

  const error = validateFileCandidate(file);
  if (error) {
    localError.value = error;
    if (isControlled.value) {
      // Keep the authoritative selection; only surface the validation error.
      emit("validation", error);
    } else {
      releasePreview();
    }
    resetInput();
    return;
  }

  if (isControlled.value) {
    try {
      const selection = await readFileSelection(file);
      if (token !== readToken) {
        return;
      }
      emit("update:modelValue", selection);
      emit("validation", null);
    } catch {
      if (token !== readToken) {
        return;
      }
      const message = "No fue posible leer la imagen seleccionada.";
      localError.value = message;
      emit("validation", message);
    }
    return;
  }

  releasePreview();
  internalSelection.value = {
    name: file.name,
    mime: file.type,
    sizeBytes: file.size,
    dataUrl: URL.createObjectURL(file),
  };
}

onBeforeUnmount(() => {
  if (!isControlled.value) {
    releasePreview();
  }
});
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="block text-sm font-medium text-ink">{{ label }}</label>
    <input
      :id="id"
      ref="input"
      :data-testid="id + '-input'"
      type="file"
      :accept="accept"
      class="block w-full cursor-pointer rounded-lg border border-dashed border-line bg-surface p-3 text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-brand file:px-3 file:py-1.5 file:text-[var(--ls-primary-ink)]"
      @change="onChange"
    />
    <p v-if="help" class="text-xs text-muted">{{ help }}</p>
    <div
      v-if="activeSelection"
      class="flex items-center gap-3 rounded-lg border border-line bg-canvas p-2"
    >
      <img
        :src="activeSelection.dataUrl"
        :data-testid="id + '-preview'"
        alt="Vista previa del logo seleccionado"
        class="size-12 rounded object-contain"
      />
      <p :data-testid="id + '-name'" class="min-w-0 flex-1 text-xs text-ink">
        {{ activeSelection.name }} ·
        {{ Math.max(1, Math.round(activeSelection.sizeBytes / 1024)) }} KB
      </p>
      <button
        type="button"
        :data-testid="id + '-clear'"
        class="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs text-ink hover:tint-primary"
        @click="clear"
      >
        <X class="size-3" aria-hidden="true" />
        Quitar
      </button>
    </div>
    <p
      v-if="localError || error"
      :data-testid="id + '-error'"
      class="text-xs text-[var(--color-danger)]"
      role="alert"
    >
      {{ localError || error }}
    </p>
  </div>
</template>
