<script setup lang="ts">
withDefaults(
  defineProps<{
    id: string;
    label: string;
    type?: "date" | "time" | "datetime-local" | "month";
    help?: string;
    error?: string;
    disabled?: boolean;
    required?: boolean;
    min?: string;
    max?: string;
  }>(),
  {
    type: "date",
    help: "",
    error: "",
    disabled: false,
    required: false,
    min: "",
    max: "",
  },
);

const model = defineModel<string>({ default: "" });
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="block text-sm font-medium text-ink">{{ label }}</label>
    <input
      :id="id"
      v-model="model"
      :type="type"
      :min="min || undefined"
      :max="max || undefined"
      :disabled="disabled"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink disabled:opacity-60"
      :class="error ? 'border-[var(--color-danger)]' : 'border-line'"
    />
    <p v-if="help && !error" class="text-xs text-muted">{{ help }}</p>
    <p v-if="error" class="text-xs text-[var(--color-danger)]">{{ error }}</p>
  </div>
</template>
