<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { X } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{ id: string; label: string; accept?: string; help?: string; error?: string }>(),
  {
    accept: "image/png,image/jpeg,image/webp",
    help: "",
    error: "",
  },
);

const ALLOWED = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

const input = ref<HTMLInputElement | null>(null);
const preview = ref<string | null>(null);
const fileName = ref("");
const fileSize = ref("");
const localError = ref("");

function releasePreview(): void {
  if (preview.value) {
    URL.revokeObjectURL(preview.value);
    preview.value = null;
  }
}

function resetInput(): void {
  if (input.value) {
    input.value.value = "";
  }
}

function clear(): void {
  releasePreview();
  fileName.value = "";
  fileSize.value = "";
  localError.value = "";
  resetInput();
}

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  releasePreview();
  localError.value = "";

  if (!file) {
    fileName.value = "";
    fileSize.value = "";
    return;
  }

  if (!ALLOWED.includes(file.type)) {
    localError.value = "Formato no permitido. Use PNG, JPEG o WebP.";
    fileName.value = "";
    fileSize.value = "";
    resetInput();
    return;
  }

  if (file.size > MAX_BYTES) {
    localError.value = "El archivo supera el máximo de 2 MB.";
    fileName.value = "";
    fileSize.value = "";
    resetInput();
    return;
  }

  fileName.value = file.name;
  fileSize.value = `${Math.max(1, Math.round(file.size / 1024))} KB`;
  preview.value = URL.createObjectURL(file);
}

onBeforeUnmount(releasePreview);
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
    <div v-if="preview" class="flex items-center gap-3 rounded-lg border border-line bg-canvas p-2">
      <img
        :src="preview"
        :data-testid="id + '-preview'"
        alt="Vista previa del logo seleccionado"
        class="size-12 rounded object-contain"
      />
      <p :data-testid="id + '-name'" class="min-w-0 flex-1 text-xs text-ink">
        {{ fileName }} · {{ fileSize }}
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
    <p v-if="localError || error" :data-testid="id + '-error'" class="text-xs text-[var(--color-danger)]" role="alert">
      {{ localError || error }}
    </p>
  </div>
</template>
