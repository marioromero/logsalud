<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    slots: { date: string; start: string }[];
    selectedStart?: string;
    prefix?: string;
  }>(),
  {
    selectedStart: "",
    prefix: "booking-slot-",
  },
);

const emit = defineEmits<{ (event: "select", start: string): void }>();
const morning = computed(() => props.slots.filter((slot) => slot.start < "12:00"));
const afternoon = computed(() => props.slots.filter((slot) => slot.start >= "12:00"));
</script>

<template>
  <div class="grid gap-2" data-testid="slot-grid">
    <fieldset v-if="morning.length" class="grid min-w-0 gap-2">
      <legend class="text-xs font-medium text-muted">Mañana</legend>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        <button
          v-for="slot in morning"
          :key="slot.date + 'T' + slot.start"
          type="button"
          :data-testid="prefix + slot.date + 'T' + slot.start"
          :aria-pressed="selectedStart === slot.start"
          class="rounded-lg border px-2 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
          :class="
            selectedStart === slot.start
              ? 'border-transparent bg-brand text-[var(--ls-primary-ink)]'
              : 'border-line bg-surface text-ink hover:tint-primary'
          "
          @click="emit('select', slot.start)"
        >
          {{ slot.start }}
        </button>
      </div>
    </fieldset>
    <fieldset v-if="afternoon.length" class="grid min-w-0 gap-2">
      <legend class="text-xs font-medium text-muted">Tarde</legend>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        <button
          v-for="slot in afternoon"
          :key="slot.date + 'T' + slot.start"
          type="button"
          :data-testid="prefix + slot.date + 'T' + slot.start"
          :aria-pressed="selectedStart === slot.start"
          class="rounded-lg border px-2 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
          :class="
            selectedStart === slot.start
              ? 'border-transparent bg-brand text-[var(--ls-primary-ink)]'
              : 'border-line bg-surface text-ink hover:tint-primary'
          "
          @click="emit('select', slot.start)"
        >
          {{ slot.start }}
        </button>
      </div>
    </fieldset>
  </div>
</template>
