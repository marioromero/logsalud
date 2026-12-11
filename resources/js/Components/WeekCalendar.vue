<script setup lang="ts">
import type { CalendarSlot } from "../Types";

defineProps<{ slots: CalendarSlot[]; days: string[] }>();

const tone: Record<CalendarSlot["state"], string> = {
  free: "border-line bg-surface text-ink hover:tint-primary",
  busy: "border-[var(--ls-primary-line)] tint-primary text-primary",
  blocked: "border-line bg-canvas text-muted line-through",
};

function dayLabel(slot: CalendarSlot): string {
  return `${slot.day} ${slot.time} ${slot.state}`;
}
</script>

<template>
  <div class="space-y-2">
    <div class="hidden grid-cols-6 gap-2 text-xs font-medium text-muted sm:grid">
      <span v-for="day in days" :key="day">{{ day }}</span>
    </div>
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-6">
      <button
        v-for="slot in slots"
        :key="slot.id"
        type="button"
        class="rounded-lg border px-2 py-3 text-left text-xs"
        :class="tone[slot.state]"
        :aria-label="dayLabel(slot)"
        :aria-disabled="slot.state === 'blocked' ? 'true' : undefined"
        :disabled="slot.state === 'blocked'"
      >
        <span class="block font-semibold">{{ slot.time }}</span>
        <span class="block sm:hidden">{{ slot.day }}</span>
        <span class="block capitalize">{{ slot.state === "free" ? "Libre" : slot.state === "busy" ? "Ocupado" : "Bloqueado" }}</span>
      </button>
    </div>
  </div>
</template>
