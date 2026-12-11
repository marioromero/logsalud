<script setup lang="ts">
import type { Component } from "vue";
import CatalogIcon from "./CatalogIcon.vue";
import type { SectionIcon } from "../Data/catalog";

const props = withDefaults(
  defineProps<{
    id: string;
    control?: string;
    title: string;
    description?: string;
    tone?: "primary" | "secondary" | "blend";
    icon?: Component;
    iconName?: SectionIcon;
  }>(),
  { control: "", description: "", tone: "primary", icon: undefined, iconName: undefined },
);

const accent: Record<string, string> = {
  primary: "border-t-[3px] border-t-[var(--ls-brand-primary)]",
  secondary: "border-t-[3px] border-t-[var(--ls-brand-secondary)]",
  blend: "border-t-[3px] border-t-[var(--ls-brand-blend)]",
};

const chip: Record<string, string> = {
  primary: "tint-primary text-primary",
  secondary: "tint-secondary text-secondary",
  blend: "tint-blend text-[var(--ls-blend-ink)]",
};
</script>

<template>
  <section
    :id="control ? 'control-' + control : id"
    :data-control="control || undefined"
    :data-section="id"
    class="scroll-mt-24 space-y-3"
  >
    <div
      class="relative overflow-hidden rounded-xl border border-line bg-surface px-4 py-4 shadow-sm"
      :class="accent[props.tone]"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex min-w-0 items-start gap-3">
          <span
            v-if="iconName || icon"
            class="grid size-10 shrink-0 place-items-center rounded-lg"
            :class="chip[props.tone]"
            aria-hidden="true"
          >
            <CatalogIcon v-if="iconName" :name="iconName" class="size-5" />
            <component :is="icon" v-else class="size-5" />
          </span>
          <div class="min-w-0">
            <h2 class="text-lg font-semibold tracking-tight text-ink">{{ title }}</h2>
            <p v-if="description" class="mt-0.5 text-sm text-muted">{{ description }}</p>
          </div>
        </div>
        <slot name="badge" />
      </div>
    </div>
    <slot />
  </section>
</template>
