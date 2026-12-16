<script setup lang="ts">
import { computed, ref, watch } from "vue";
import ListPager from "../Agenda/ListPager.vue";
import { formatTimestamp } from "../Shared/patients";
import type { Program } from "../Shared/programs";

const props = defineProps<{ program: Program }>();
const PAGE_SIZE = 5;
const page = ref(1);

const total = computed(() => props.program.history.length);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));
const paged = computed(() =>
  props.program.history.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
);

watch(
  () => props.program.id,
  () => {
    page.value = 1;
  },
);
watch(pageCount, (count) => {
  if (page.value > count) {
    page.value = count;
  }
});
</script>

<template>
  <div data-testid="program-history" class="grid gap-2">
    <ol v-if="paged.length" class="space-y-2">
      <li
        v-for="event in paged"
        :key="event.id"
        data-testid="program-history-event"
        class="rounded-md border border-line bg-canvas p-2 text-xs"
      >
        <p class="font-medium text-ink">{{ event.action }}</p>
        <p class="mt-0.5 text-muted">
          {{ formatTimestamp(event.at) }} · {{ event.actorName }}
        </p>
        <p class="mt-0.5 break-words text-muted">{{ event.detail }}</p>
      </li>
    </ol>
    <p v-else data-testid="program-history-empty" class="text-xs text-muted">
      Sin eventos registrados para este programa.
    </p>
    <ListPager
      v-if="total > 0"
      prefix="program-history"
      :page="page"
      :page-count="pageCount"
      :total="total"
      :page-size="PAGE_SIZE"
      label="eventos"
      @update:page="page = $event"
    />
  </div>
</template>
