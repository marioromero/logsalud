<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import { formatClp } from "../../Composables/formatClp";
import type { AppointmentPriceItem } from "../Shared/agenda";

const props = withDefaults(
  defineProps<{
    items: AppointmentPriceItem[];
    totalClp: number;
    durationMinutes?: number;
    subtotalClp?: number;
    surchargeClp?: number;
    sectorDescription?: string | null;
    showSurcharge?: boolean;
    prefix?: string;
    totalTestId?: string;
    baseTestId?: string;
    surchargeTestId?: string;
    audience?: "patient" | "collaborator" | "admin";
  }>(),
  {
    durationMinutes: 0,
    subtotalClp: undefined,
    surchargeClp: 0,
    sectorDescription: null,
    showSurcharge: false,
    prefix: "booking",
    totalTestId: "",
    baseTestId: "",
    surchargeTestId: "",
    audience: "patient",
  },
);

const open = defineModel<boolean>("open", { default: false });
const contentId = `${props.prefix}-breakdown-content`;
const toggleTestId = `${props.prefix}-breakdown-toggle`;
</script>

<template>
  <section class="rounded-lg border border-line bg-canvas p-3" :data-testid="prefix + '-breakdown'">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-baseline gap-2">
        <span class="text-xs text-muted">Total</span>
        <strong
          :data-testid="totalTestId || prefix + '-breakdown-total'"
          class="text-base font-bold text-ink"
        >
          {{ formatClp(totalClp) }}
        </strong>
        <span v-if="durationMinutes" class="text-xs text-muted">{{ durationMinutes }} min</span>
      </div>
      <button
        type="button"
        :id="toggleTestId"
        :data-testid="toggleTestId"
        :aria-expanded="open"
        :aria-controls="contentId"
        class="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:tint-primary"
        @click="open = !open"
      >
        {{ open ? "Ocultar desglose" : "Ver desglose" }}
        <ChevronDown
          class="size-3.5 transition-transform"
          :class="open ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </button>
    </div>

    <div
      v-show="open"
      :id="contentId"
      :data-testid="prefix + '-breakdown-content'"
      class="mt-3 grid gap-2 text-xs"
    >
      <div
        v-for="item in items"
        :key="item.treatmentId"
        :data-testid="prefix + '-breakdown-item-' + item.treatmentId"
        class="grid gap-1 border-t border-line pt-2 first:border-t-0 first:pt-0"
      >
        <div class="flex items-start justify-between gap-3">
          <span class="text-ink">{{ item.treatmentName }} · {{ item.durationMinutes }} min</span>
          <span class="text-right font-medium text-ink">{{ formatClp(item.agreedPriceClp) }}</span>
        </div>
        <div v-if="item.adjustmentClp !== 0" class="text-muted">
          Original {{ formatClp(item.catalogPriceClp) }} ·
          {{ item.adjustmentClp < 0 ? "Descuento" : "Ajuste" }}
          {{ formatClp(Math.abs(item.adjustmentClp)) }}
          <template v-if="audience === 'admin' && item.adjustmentReason">
            · {{ item.adjustmentReason }} · {{ item.adjustedByName }}
          </template>
        </div>
        <div
          v-else-if="audience === 'admin' && item.adjustmentReason"
          :data-testid="prefix + '-breakdown-item-note-' + item.treatmentId"
          class="text-muted"
        >
          Precio acordado · {{ item.adjustmentReason }} · {{ item.adjustedByName }}
        </div>
        <slot name="item-extra" :item="item" />
      </div>
      <slot name="editor" />
      <div
        v-if="subtotalClp !== undefined"
        class="flex justify-between gap-3 border-t border-line pt-2 text-muted"
      >
        <span>Subtotal</span>
        <span :data-testid="baseTestId || prefix + '-breakdown-subtotal'">
          {{ formatClp(subtotalClp) }}
        </span>
      </div>
      <div
        v-if="showSurcharge"
        class="flex justify-between gap-3 text-muted"
      >
        <span>
          Recargo sector{{ sectorDescription ? ` (${sectorDescription})` : "" }}
        </span>
        <span :data-testid="surchargeTestId || prefix + '-breakdown-surcharge'">
          {{ formatClp(surchargeClp) }}
        </span>
      </div>
      <div class="flex justify-between gap-3 border-t border-line pt-2 font-semibold text-ink">
        <span>Total</span>
        <span>{{ formatClp(totalClp) }}</span>
      </div>
    </div>
  </section>
</template>
