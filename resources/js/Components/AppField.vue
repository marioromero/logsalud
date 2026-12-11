<script setup lang="ts">
withDefaults(
  defineProps<{
    id: string;
    label: string;
    type?: string;
    placeholder?: string;
    help?: string;
    error?: string;
    required?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    autocomplete?: string;
  }>(),
  { type: "text", placeholder: "", help: "", error: "", required: false, disabled: false, readonly: false, autocomplete: "off" },
);

const model = defineModel<string>({ default: "" });
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="block text-sm font-medium text-ink">
      {{ label }}<span v-if="required" class="text-[var(--color-danger)]" aria-hidden="true"> *</span>
    </label>
    <input
      :id="id"
      v-model="model"
      :type="type"
      :placeholder="placeholder"
      :required="required"
      :disabled="disabled"
      :readonly="readonly"
      :autocomplete="autocomplete"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="error ? id + '-error' : help ? id + '-help' : undefined"
      class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted disabled:opacity-60"
      :class="error ? 'border-[var(--color-danger)]' : 'border-line'"
    />
    <p v-if="help && !error" :id="id + '-help'" class="text-xs text-muted">{{ help }}</p>
    <p v-if="error" :id="id + '-error'" class="text-xs text-[var(--color-danger)]">{{ error }}</p>
  </div>
</template>
