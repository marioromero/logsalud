<script setup lang="ts">
import { ref } from "vue";
import { Check, Copy } from "lucide-vue-next";

const props = defineProps<{ value: string; label: string }>();
const copied = ref(false);

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.value);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 1500);
  } catch {
    copied.value = false;
  }
}
</script>

<template>
  <div class="space-y-1.5">
    <label :for="'copy-' + label" class="block text-sm font-medium text-ink">{{ label }}</label>
    <div class="flex gap-2">
      <input
        :id="'copy-' + label"
        :value="value"
        readonly
        class="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
      />
      <button
        type="button"
        class="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 text-sm text-ink hover:tint-primary"
        @click="copy"
      >
        <Check v-if="copied" class="size-4" aria-hidden="true" />
        <Copy v-else class="size-4" aria-hidden="true" />
        {{ copied ? "Copiado" : "Copiar" }}
      </button>
    </div>
  </div>
</template>
