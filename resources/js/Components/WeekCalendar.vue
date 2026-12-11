<script setup lang="ts">
import { computed } from "vue";
import type { CalendarSlot } from "../Types";

const props = defineProps<{ slots: CalendarSlot[]; days: string[] }>();
const model = defineModel<string | null>({ default: null });

const groups = computed(() =>
  props.days.map((day) => ({
    day,
    slots: props.slots.filter((slot) => slot.day === day),
  })),
);

function isSelected(slot: CalendarSlot): boolean {
  return model.value === slot.id;
}

function select(slot: CalendarSlot): void {
  if (slot.state !== "free") {
    return;
  }
  model.value = isSelected(slot) ? null : slot.id;
}

function stateLabel(slot: CalendarSlot): string {
  if (slot.state === "free") {
    return isSelected(slot) ? "Seleccionado" : "Libre";
  }
  return slot.state === "busy" ? "Ocupado" : "No disponible";
}

function slotLabel(slot: CalendarSlot): string {
  return `${slot.day} ${slot.time} ${stateLabel(slot)}`;
}
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-6">
    <section
      v-for="group in groups"
      :key="group.day"
      :data-day="group.day"
      class="space-y-2"
      :aria-label="'Agenda del ' + group.day"
    >
      <h4 class="text-xs font-semibold uppercase tracking-wide text-muted">{{ group.day }}</h4>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-1">
        <button
          v-for="slot in group.slots"
          :key="slot.id"
          type="button"
          :data-testid="'slot-' + slot.id"
          :data-state="slot.state"
          :disabled="slot.state !== 'free'"
          :aria-pressed="slot.state === 'free' ? isSelected(slot) : undefined"
          :aria-label="slotLabel(slot)"
          class="rounded-lg border px-2 py-3 text-left text-xs disabled:cursor-not-allowed"
          :class="[
            slot.state === 'free'
              ? isSelected(slot)
                ? 'border-brand bg-brand text-[var(--ls-primary-ink)]'
                : 'border-line bg-surface text-ink hover:tint-primary'
              : '',
            slot.state === 'busy' ? 'border-[var(--ls-primary-line)] tint-primary text-primary' : '',
            slot.state === 'blocked' ? 'border-line bg-canvas text-muted line-through opacity-70' : '',
          ]"
          @click="select(slot)"
        >
          <span class="block font-semibold">
            {{ slot.time }}
            <span v-if="slot.now" class="ml-1 rounded bg-[var(--color-warning)] px-1 text-[10px] text-white">Ahora</span>
          </span>
          <span class="block">{{ stateLabel(slot) }}</span>
        </button>
      </div>
    </section>
  </div>
</template>
