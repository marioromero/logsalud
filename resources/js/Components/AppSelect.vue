<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    id: string;
    label: string;
    options: { value: string; label: string }[];
    placeholder?: string;
    help?: string;
    error?: string;
    disabled?: boolean;
    required?: boolean;
    loading?: boolean;
  }>(),
  {
    placeholder: "Seleccionar",
    help: "",
    error: "",
    disabled: false,
    required: false,
    loading: false,
  },
);

const model = defineModel<string>({ default: "" });
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="block text-sm font-medium text-ink">
      {{ label }}<span v-if="required" class="text-[var(--color-danger)]" aria-hidden="true"> *</span>
    </label>
    <select
      :id="id"
      v-model="model"
      :disabled="disabled || loading"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      :aria-busy="loading || undefined"
      class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink disabled:opacity-60"
      :class="error ? 'border-[var(--color-danger)]' : 'border-line'"
    >
      <option value="" disabled>{{ loading ? "Cargando…" : placeholder }}</option>
      <option v-for="option in options" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <p v-if="help && !error" class="text-xs text-muted">{{ help }}</p>
    <p v-if="error" class="text-xs text-[var(--color-danger)]">{{ error }}</p>
  </div>
</template>
