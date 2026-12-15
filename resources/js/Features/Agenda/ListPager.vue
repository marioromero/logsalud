<script setup lang="ts">
import { computed } from "vue";
import AppButton from "../../Components/AppButton.vue";

const props = withDefaults(
  defineProps<{
    page: number;
    pageCount: number;
    total: number;
    pageSize?: number;
    prefix: string;
    label?: string;
  }>(),
  { pageSize: 5, label: "elementos" },
);
const emit = defineEmits<{ (event: "update:page", page: number): void }>();

const from = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.pageSize + 1));
const to = computed(() => Math.min(props.page * props.pageSize, props.total));

function move(delta: number): void {
  const next = Math.min(Math.max(1, props.page + delta), Math.max(1, props.pageCount));
  if (next !== props.page) {
    emit("update:page", next);
  }
}
</script>

<template>
  <nav
    :aria-label="'Paginación de ' + label"
    :data-testid="prefix + '-pager'"
    class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
  >
    <span :data-testid="prefix + '-status'">
      Mostrando {{ from }}–{{ to }} de {{ total }} {{ label }} · Página {{ page }} de {{ pageCount }}
    </span>
    <div class="flex items-center gap-1">
      <AppButton
        size="sm"
        variant="ghost"
        :disabled="page <= 1"
        :data-testid="prefix + '-prev'"
        :aria-label="'Página anterior de ' + label"
        @click="move(-1)"
      >
        Anterior
      </AppButton>
      <AppButton
        size="sm"
        variant="ghost"
        :disabled="page >= pageCount"
        :data-testid="prefix + '-next'"
        :aria-label="'Página siguiente de ' + label"
        @click="move(1)"
      >
        Siguiente
      </AppButton>
    </div>
  </nav>
</template>
