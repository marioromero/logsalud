<script setup lang="ts">
import AppInfoHelp from "../../Components/AppInfoHelp.vue";
import type { LeadTime } from "./booking";
const rule = defineModel<LeadTime>({ required: true });
withDefaults(defineProps<{ label: string; help?: string }>(), { help: "" });
</script>

<template>
  <fieldset class="min-w-0">
    <legend class="mb-2">
      <span class="inline-flex items-center gap-1.5 font-medium">
        {{ label }}
        <AppInfoHelp v-if="help" :label="label" :text="help" />
      </span>
    </legend>
    <div class="flex gap-2">
      <input v-model.number="rule.amount" type="number" min="1" step="1" required aria-label="Cantidad"
        class="w-24 rounded-lg border border-line bg-surface p-2 text-ink" />
      <select v-model="rule.unit" aria-label="Unidad" class="min-w-0 flex-1 rounded-lg border border-line bg-surface p-2 text-ink">
        <option value="days">Días</option>
        <option value="weeks">Semanas</option>
        <option value="months">Meses</option>
      </select>
    </div>
  </fieldset>
</template>
