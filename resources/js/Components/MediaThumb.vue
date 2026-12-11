<script setup lang="ts">
import { ref } from "vue";
import { FileText, Image } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    name: string;
    kind?: "image" | "document";
    shared?: boolean;
    state?: "ready" | "loading" | "error";
  }>(),
  { kind: "document", shared: false, state: "ready" },
);

const expanded = ref(false);
</script>

<template>
  <figure class="space-y-1">
    <button
      v-if="state === 'ready'"
      type="button"
      class="flex w-full items-center justify-center rounded-lg border border-dashed border-line tint-primary text-primary transition-[height]"
      :class="expanded ? 'h-40' : 'h-20'"
      :aria-expanded="expanded"
      :aria-label="'Ampliar ' + name"
      @click="expanded = !expanded"
    >
      <Image v-if="kind === 'image'" :class="expanded ? 'size-12' : 'size-6'" aria-hidden="true" />
      <FileText v-else :class="expanded ? 'size-12' : 'size-6'" aria-hidden="true" />
    </button>
    <div v-else-if="state === 'loading'" class="h-20 w-full animate-pulse rounded-lg bg-canvas" aria-label="Cargando adjunto" />
    <div v-else class="flex h-20 w-full items-center justify-center rounded-lg border border-[var(--color-danger)] text-xs text-[var(--color-danger)]" role="alert">
      Error de carga
    </div>
    <figcaption class="text-xs text-ink">
      {{ name }}
      <span class="block text-muted">
        {{ shared ? "Compartido (ilustrativo)" : "Privado (ilustrativo)" }}
      </span>
    </figcaption>
  </figure>
</template>
