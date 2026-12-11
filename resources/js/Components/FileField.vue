<script setup lang="ts">
import { ref } from "vue";

withDefaults(
  defineProps<{ id: string; label: string; accept?: string; help?: string; error?: string }>(),
  { accept: "image/png,image/jpeg,image/webp", help: "", error: "" },
);

const files = ref<string[]>([]);

function onChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  files.value = Array.from(input.files ?? []).map((file) => `${file.name} · ${Math.round(file.size / 1024)} KB`);
}
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="block text-sm font-medium text-ink">{{ label }}</label>
    <input
      :id="id"
      type="file"
      :accept="accept"
      class="block w-full cursor-pointer rounded-lg border border-dashed border-line bg-surface p-3 text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-white"
      @change="onChange"
    />
    <p v-if="help" class="text-xs text-muted">{{ help }}</p>
    <ul v-if="files.length" class="space-y-1 text-xs text-ink">
      <li v-for="file in files" :key="file">{{ file }}</li>
    </ul>
    <p v-if="error" class="text-xs text-[var(--color-danger)]">{{ error }}</p>
  </div>
</template>
