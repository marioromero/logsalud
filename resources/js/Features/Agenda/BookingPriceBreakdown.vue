<script setup lang="ts">
import { computed } from "vue";
import { ChevronDown } from "lucide-vue-next";
import { formatClp } from "../../Composables/formatClp";
import type { AppointmentPriceItem, BookingKind } from "../Shared/agenda";

const props = withDefaults(
  defineProps<{
    items?: AppointmentPriceItem[];
    totalClp?: number | null;
    durationMinutes?: number;
    subtotalClp?: number | null;
    surchargeClp?: number;
    sectorDescription?: string | null;
    showSurcharge?: boolean;
    prefix?: string;
    totalTestId?: string;
    baseTestId?: string;
    surchargeTestId?: string;
    durationTestId?: string;
    audience?: "patient" | "collaborator" | "admin";
    kind?: BookingKind;
    showPrices?: boolean;
  }>(),
  {
    items: () => [],
    totalClp: null,
    durationMinutes: 0,
    subtotalClp: undefined,
    surchargeClp: 0,
    sectorDescription: null,
    showSurcharge: false,
    prefix: "booking",
    totalTestId: "",
    baseTestId: "",
    surchargeTestId: "",
    durationTestId: "",
    audience: "patient",
    kind: "catalog",
    showPrices: true,
  },
);

const open = defineModel<boolean>("open", { default: false });
const contentId = `${props.prefix}-breakdown-content`;
const toggleTestId = `${props.prefix}-breakdown-toggle`;

const isInitial = computed(() => props.kind === "initial");
const showBase = computed(
  () => props.showPrices && props.totalClp !== null && props.totalClp !== undefined,
);
const initialVisible = computed(() => showBase.value || props.showSurcharge);
const catalogVisible = computed(
  () => props.showPrices || props.showSurcharge || props.durationMinutes > 0,
);
</script>

<template>
  <section
    v-if="(isInitial && initialVisible) || (!isInitial && catalogVisible)"
    class="rounded-lg border border-line bg-canvas p-3"
    :data-testid="prefix + '-breakdown'"
  >
    <template v-if="isInitial">
      <div v-if="showBase" class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-baseline gap-2">
          <span class="text-xs text-muted">Total</span>
          <strong
            :data-testid="totalTestId || prefix + '-breakdown-total'"
            class="text-base font-bold text-ink"
          >
            {{ formatClp(totalClp ?? 0) }}
          </strong>
        </div>
      </div>
      <div v-else-if="showSurcharge" class="flex items-center justify-between gap-3 text-sm">
        <span class="text-muted">Recargo a domicilio</span>
        <strong
          :data-testid="surchargeTestId || prefix + '-breakdown-surcharge'"
          class="font-semibold text-ink"
        >
          {{ formatClp(surchargeClp) }}
        </strong>
      </div>
      <div v-if="showBase && showSurcharge" class="mt-2 grid gap-1 text-xs">
        <div class="flex justify-between gap-3 text-muted">
          <span>Precio de la consulta</span>
          <span :data-testid="baseTestId || prefix + '-breakdown-base'">
            {{ formatClp(subtotalClp ?? 0) }}
          </span>
        </div>
        <div class="flex justify-between gap-3 text-muted">
          <span>Recargo a domicilio</span>
          <span :data-testid="surchargeTestId || prefix + '-breakdown-surcharge'">
            {{ formatClp(surchargeClp) }}
          </span>
        </div>
      </div>
      <p v-if="durationMinutes" class="mt-2 text-xs text-muted">
        <span :data-testid="durationTestId || undefined">{{ durationMinutes }} min</span>
      </p>
    </template>

    <template v-else>
      <template v-if="showPrices">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-baseline gap-2">
            <span class="text-xs text-muted">Total</span>
            <strong
              :data-testid="totalTestId || prefix + '-breakdown-total'"
              class="text-base font-bold text-ink"
            >
              {{ formatClp(totalClp ?? 0) }}
            </strong>
            <span
              v-if="durationMinutes && items.length > 1"
              :data-testid="durationTestId || undefined"
              class="text-xs text-muted"
            >{{ durationMinutes }} min</span>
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
              <span class="text-ink">
                {{ item.treatmentName }}<template v-if="items.length > 1"> · {{ item.durationMinutes }} min</template>
              </span>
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
            v-if="items.length > 1 && subtotalClp !== undefined && subtotalClp !== null"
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
        </div>
      </template>
      <div v-else class="grid gap-2 text-xs">
        <div v-if="durationMinutes && items.length > 1" class="flex justify-between gap-3">
          <span class="text-muted">Duración</span>
          <span :data-testid="durationTestId || undefined" class="font-medium text-ink">
            {{ durationMinutes }} min
          </span>
        </div>
        <div v-if="showSurcharge" class="flex justify-between gap-3">
          <span class="text-muted">
            Recargo sector{{ sectorDescription ? ` (${sectorDescription})` : "" }}
          </span>
          <span
            :data-testid="surchargeTestId || prefix + '-breakdown-surcharge'"
            class="font-medium text-ink"
          >
            {{ formatClp(surchargeClp) }}
          </span>
        </div>
      </div>
    </template>
  </section>
</template>
