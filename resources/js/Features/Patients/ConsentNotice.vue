<script setup lang="ts">
import { computed } from "vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import { PRIVACY_NOTICE, privacyNoticeParagraphs } from "../Shared/patients";

const props = withDefaults(
  defineProps<{
    id: string;
    initiallyOpen?: boolean;
    practiceName?: string;
    responsibleName?: string;
    assignedNames?: string[];
  }>(),
  {
    initiallyOpen: true,
    practiceName: "",
    responsibleName: "",
    assignedNames: () => [],
  },
);

const paragraphs = computed(() =>
  privacyNoticeParagraphs(
    props.practiceName,
    props.responsibleName,
    props.assignedNames,
  ),
);
</script>

<template>
  <AppDisclosure
    :id="props.id"
    :title="PRIVACY_NOTICE.title"
    :description="PRIVACY_NOTICE.version + ' · ' + PRIVACY_NOTICE.status"
    :initially-open="props.initiallyOpen"
  >
    <div :data-testid="props.id + '-notice'" class="space-y-2 text-xs text-muted">
      <p class="font-medium text-ink">{{ PRIVACY_NOTICE.summary }}</p>
      <p v-for="(paragraph, index) in paragraphs" :key="index">
        {{ paragraph }}
      </p>
      <p :data-testid="props.id + '-version'" class="font-medium text-muted">
        Versión del aviso: {{ PRIVACY_NOTICE.version }} · {{ PRIVACY_NOTICE.status }}
      </p>
    </div>
  </AppDisclosure>
</template>
