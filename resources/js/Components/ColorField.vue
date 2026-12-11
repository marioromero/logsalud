<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{ id: string; label: string; help?: string; error?: string }>(),
  { help: "", error: "" },
);

const model = defineModel<string>({ default: "#396c91" });

const swatch = computed(() => ({ backgroundColor: model.value }));
</script>

<template>
  <div class="space-y-1.5">
    <label :for="props.id" class="block text-sm font-medium text-ink">{{ props.label }}</label>
    <div class="flex items-center gap-2">
      <input
        :id="props.id"
        v-model="model"
        type="color"
        class="size-10 cursor-pointer rounded-lg border border-line bg-surface p-1"
      />
      <input
        v-model="model"
        type="text"
        inputmode="text"
        spellcheck="false"
        maxlength="7"
        class="w-28 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-sm uppercase text-ink"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="props.id + '-preview'"
      />
      <span :id="props.id + '-preview'" class="size-6 rounded-full border border-line" :style="swatch" aria-hidden="true" />
    </div>
    <p v-if="help && !error" class="text-xs text-muted">{{ help }}</p>
    <p v-if="error" class="text-xs text-[var(--color-danger)]">{{ error }}</p>
  </div>
</template>
