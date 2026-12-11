<script setup lang="ts">
import { FileText, Image } from "lucide-vue-next";

withDefaults(defineProps<{ name: string; kind?: "image" | "document"; shared?: boolean }>(), {
  kind: "document",
  shared: false,
});
</script>

<template>
  <figure class="space-y-1">
    <div class="flex h-20 w-full items-center justify-center rounded-lg border border-dashed border-line tint-primary text-primary">
      <Image v-if="kind === 'image'" class="size-6" aria-hidden="true" />
      <FileText v-else class="size-6" aria-hidden="true" />
    </div>
    <figcaption class="text-xs text-ink">
      {{ name }}
      <span class="block text-muted">{{ shared ? "Compartido (ilustrativo)" : "Privado (ilustrativo)" }}</span>
    </figcaption>
  </figure>
</template>
