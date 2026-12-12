<script setup lang="ts">
import { ref } from "vue";
import { ChevronDown } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{ id: string; title: string; description?: string; initiallyOpen?: boolean }>(),
  {
    description: "",
    initiallyOpen: true,
  },
);

const open = ref(props.initiallyOpen);
</script>

<template>
  <section class="rounded-xl border border-line bg-surface">
    <h3 class="m-0">
      <button
        type="button"
        :id="id + '-toggle'"
        :data-testid="id + '-toggle'"
        :aria-expanded="open"
        :aria-controls="id + '-content'"
        class="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold text-ink hover:tint-primary"
        @click="open = !open"
      >
        <span class="min-w-0">
          {{ title }}
          <span v-if="description" class="mt-0.5 block text-xs font-normal text-muted">
            {{ description }}
          </span>
        </span>
        <ChevronDown
          class="size-4 shrink-0 transition-transform"
          :class="open ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </button>
    </h3>
    <div v-show="open" :id="id + '-content'" :data-testid="id + '-content'" class="space-y-3 px-4 pb-4">
      <slot />
    </div>
  </section>
</template>
