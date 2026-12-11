<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { TableColumn, TableRow } from "../Types";

const props = withDefaults(
  defineProps<{
    columns: TableColumn[];
    rows: TableRow[];
    emptyLabel?: string;
    loading?: boolean;
    error?: string;
    searchable?: boolean;
    filterKey?: string;
    pageSize?: number;
  }>(),
  {
    emptyLabel: "Sin registros",
    loading: false,
    error: "",
    searchable: false,
    filterKey: "",
    pageSize: 0,
  },
);

const search = ref("");
const filter = ref("");
const sortKey = ref("");
const sortDirection = ref<1 | -1>(1);
const page = ref(1);

watch([search, filter], () => {
  page.value = 1;
});

const filterOptions = computed(() => {
  if (!props.filterKey) {
    return [];
  }
  return Array.from(new Set(props.rows.map((row) => row[props.filterKey]).filter(Boolean)));
});

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase();
  let data = props.rows.filter((row) => {
    const matchesSearch =
      !term || Object.values(row).some((value) => String(value).toLowerCase().includes(term));
    const matchesFilter = !props.filterKey || !filter.value || row[props.filterKey] === filter.value;
    return matchesSearch && matchesFilter;
  });
  if (sortKey.value) {
    const key = sortKey.value;
    const direction = sortDirection.value;
    data = [...data].sort((a, b) => String(a[key]).localeCompare(String(b[key]), "es") * direction);
  }
  return data;
});

const pageCount = computed(() =>
  props.pageSize > 0 ? Math.max(1, Math.ceil(filtered.value.length / props.pageSize)) : 1,
);

const pageRows = computed(() => {
  if (props.pageSize <= 0) {
    return filtered.value;
  }
  const start = (page.value - 1) * props.pageSize;
  return filtered.value.slice(start, start + props.pageSize);
});

function toggleSort(key: string): void {
  if (sortKey.value === key) {
    sortDirection.value = sortDirection.value === 1 ? -1 : 1;
  } else {
    sortKey.value = key;
    sortDirection.value = 1;
  }
}

function ariaSort(key: string): "ascending" | "descending" | "none" {
  if (sortKey.value !== key) {
    return "none";
  }
  return sortDirection.value === 1 ? "ascending" : "descending";
}

function go(delta: number): void {
  page.value = Math.min(pageCount.value, Math.max(1, page.value + delta));
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-line bg-surface">
    <div v-if="searchable" class="flex flex-wrap items-center gap-2 border-b border-line p-2">
      <input
        v-model="search"
        data-testid="table-search"
        type="search"
        placeholder="Buscar…"
        aria-label="Buscar en la tabla"
        class="min-w-40 flex-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted"
      />
      <select
        v-if="filterKey && filterOptions.length"
        v-model="filter"
        data-testid="table-filter"
        aria-label="Filtrar por estado"
        class="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink"
      >
        <option value="">Todos</option>
        <option v-for="option in filterOptions" :key="option" :value="option">{{ option }}</option>
      </select>
    </div>

    <div class="overflow-x-auto">
      <table class="min-w-full text-left text-sm">
        <thead class="border-b border-line tint-primary">
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :aria-sort="ariaSort(column.key)"
              class="px-3 py-2 font-semibold text-ink"
            >
              <button
                type="button"
                class="inline-flex items-center gap-1"
                :aria-label="'Ordenar por ' + column.label"
                @click="toggleSort(column.key)"
              >
                {{ column.label }}
                <span v-if="sortKey === column.key" aria-hidden="true">
                  {{ sortDirection === 1 ? "↑" : "↓" }}
                </span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="error">
            <td :colspan="columns.length" class="px-3 py-6 text-center text-[var(--color-danger)]" role="alert">
              {{ error }}
            </td>
          </tr>
          <tr v-else-if="loading">
            <td :colspan="columns.length" class="px-3 py-6 text-center text-muted">Cargando…</td>
          </tr>
          <tr v-else-if="!pageRows.length">
            <td :colspan="columns.length" class="px-3 py-6 text-center text-muted">{{ emptyLabel }}</td>
          </tr>
          <template v-else>
            <tr v-for="row in pageRows" :key="row.id" class="border-b border-line last:border-0">
              <td v-for="column in columns" :key="column.key" class="px-3 py-2 text-ink">
                {{ row[column.key] }}
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <div
      v-if="pageSize > 0"
      class="flex items-center justify-between gap-2 border-t border-line px-2 py-1.5 text-xs text-muted"
    >
      <span data-testid="table-page">Página {{ page }} de {{ pageCount }}</span>
      <div class="flex gap-1">
        <button
          type="button"
          data-testid="table-prev"
          class="rounded border border-line px-2 py-1 text-ink disabled:opacity-40"
          :disabled="page <= 1"
          @click="go(-1)"
        >
          Anterior
        </button>
        <button
          type="button"
          data-testid="table-next"
          class="rounded border border-line px-2 py-1 text-ink disabled:opacity-40"
          :disabled="page >= pageCount"
          @click="go(1)"
        >
          Siguiente
        </button>
      </div>
    </div>
  </div>
</template>
