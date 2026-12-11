<script setup lang="ts">
withDefaults(
  defineProps<{
    id: string;
    label: string;
    kind?: "checkbox" | "radio" | "switch";
    value?: string;
    name?: string;
    help?: string;
    error?: string;
    disabled?: boolean;
  }>(),
  { kind: "checkbox", value: "", name: "", help: "", error: "", disabled: false },
);

const model = defineModel<string | boolean>({ default: false });
</script>

<template>
  <div class="space-y-1">
    <label :for="id" class="flex cursor-pointer items-start gap-2 text-sm text-ink">
      <input
        v-if="kind === 'checkbox'"
        :id="id"
        :data-testid="id"
        type="checkbox"
        :checked="Boolean(model)"
        :disabled="disabled"
        :aria-invalid="error ? 'true' : undefined"
        class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
        @change="model = ($event.target as HTMLInputElement).checked"
      />
      <input
        v-else-if="kind === 'radio'"
        :id="id"
        :data-testid="id"
        type="radio"
        :name="name"
        :value="value"
        :checked="model === value"
        :disabled="disabled"
        :aria-invalid="error ? 'true' : undefined"
        class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
        @change="model = value"
      />
      <button
        v-else
        :id="id"
        :data-testid="id"
        type="button"
        role="switch"
        :aria-checked="Boolean(model)"
        :aria-invalid="error ? 'true' : undefined"
        :disabled="disabled"
        class="relative h-5 w-9 shrink-0 rounded-full border transition disabled:opacity-50"
        :class="model ? 'border-brand bg-brand' : 'border-line bg-surface'"
        @click="model = !model"
      >
        <span
          class="absolute top-0.5 size-3.5 rounded-full shadow ring-1 ring-black/20 transition-all"
          :class="model ? 'left-4.5 bg-[var(--ls-primary-ink)]' : 'left-0.5 bg-[var(--ls-surface)]'"
        />
        <span class="sr-only">{{ label }}</span>
      </button>
      <span>
        {{ label }}
        <span v-if="help" class="block text-xs text-muted">{{ help }}</span>
        <span v-if="error" class="block text-xs text-[var(--color-danger)]">{{ error }}</span>
      </span>
    </label>
  </div>
</template>
