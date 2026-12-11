<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "danger";
    size?: "sm" | "md";
    type?: "button" | "submit";
    disabled?: boolean;
    loading?: boolean;
  }>(),
  { variant: "primary", size: "md", type: "button", disabled: false, loading: false },
);

defineEmits<{ (event: "click", payload: MouseEvent): void }>();

const variants: Record<string, string> = {
  primary: "bg-brand text-[var(--ls-primary-ink)] hover:opacity-90",
  secondary: "tint-primary text-primary border border-[var(--ls-primary-line)] hover:opacity-90",
  ghost: "bg-transparent text-ink border border-line hover:tint-primary",
  danger: "bg-[var(--color-danger)] text-white hover:opacity-90",
};
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    :class="[
      'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
      size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2 text-sm',
      variants[variant],
    ]"
    @click="$emit('click', $event)"
  >
    <span
      v-if="loading"
      class="size-3 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-hidden="true"
    />
    <slot />
  </button>
</template>
