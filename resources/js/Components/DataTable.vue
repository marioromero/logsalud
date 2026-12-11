<script setup lang="ts">
import type { TableColumn } from "../Types";

defineProps<{
  columns: TableColumn[];
  rows: Record<string, string>[];
  emptyLabel?: string;
  loading?: boolean;
}>();
</script>

<template>
  <div class="overflow-x-auto rounded-xl border border-line bg-surface">
    <table class="min-w-full text-left text-sm">
      <thead class="border-b border-line tint-primary">
        <tr>
          <th v-for="column in columns" :key="column.key" scope="col" class="px-3 py-2 font-semibold text-ink">
            {{ column.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading">
          <td :colspan="columns.length" class="px-3 py-6 text-center text-muted">Cargando…</td>
        </tr>
        <tr v-else-if="!rows.length">
          <td :colspan="columns.length" class="px-3 py-6 text-center text-muted">{{ emptyLabel ?? "Sin registros" }}</td>
        </tr>
        <template v-else>
          <tr v-for="row in rows" :key="row.id" class="border-b border-line last:border-0">
            <td v-for="column in columns" :key="column.key" class="px-3 py-2 text-ink">{{ row[column.key] }}</td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>
