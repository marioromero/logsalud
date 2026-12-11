<script setup lang="ts">
import type { Component } from "vue";
import {
  Activity,
  BadgeCheck,
  BellRing,
  CalendarDays,
  CalendarRange,
  FormInput,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LayoutPanelLeft,
  Link2,
  ListFilter,
  ListOrdered,
  MessagesSquare,
  MousePointerClick,
  Palette,
  PanelsTopLeft,
  Pipette,
  SquareStack,
  Table,
  ToggleLeft,
  Type,
  Upload,
  Users,
} from "lucide-vue-next";
import type { SectionIcon } from "../Data/catalog";

const props = defineProps<{ name: SectionIcon }>();

const icons: Record<SectionIcon, Component> = {
  grid: LayoutGrid,
  palette: Palette,
  type: Type,
  layout: LayoutPanelLeft,
  pointer: MousePointerClick,
  form: FormInput,
  select: ListFilter,
  toggle: ToggleLeft,
  date: CalendarDays,
  steps: ListOrdered,
  upload: Upload,
  color: Pipette,
  dashboard: LayoutDashboard,
  portal: Users,
  table: Table,
  card: SquareStack,
  status: BadgeCheck,
  tabs: PanelsTopLeft,
  overlay: MessagesSquare,
  feedback: BellRing,
  calendar: CalendarRange,
  plans: Layers,
  media: ImageIcon,
  timeline: Activity,
  link: Link2,
};
</script>

<template>
  <component :is="icons[props.name]" aria-hidden="true" />
</template>
