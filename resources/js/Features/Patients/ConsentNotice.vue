<script setup lang="ts">
import AppDisclosure from "../../Components/AppDisclosure.vue";
import { PRIVACY_NOTICE } from "../Shared/patients";

const props = withDefaults(
  defineProps<{ id: string; initiallyOpen?: boolean }>(),
  { initiallyOpen: true },
);
</script>

<template>
  <AppDisclosure
    :id="props.id"
    :title="PRIVACY_NOTICE.title + ' · ' + PRIVACY_NOTICE.version"
    :description="PRIVACY_NOTICE.status"
    :initially-open="props.initiallyOpen"
  >
    <div :data-testid="props.id + '-notice'" class="space-y-2 text-xs text-muted">
      <p class="font-medium text-ink">{{ PRIVACY_NOTICE.summary }}</p>
      <p v-for="(paragraph, index) in PRIVACY_NOTICE.paragraphs" :key="index">
        {{ paragraph }}
      </p>
      <p :data-testid="props.id + '-version'" class="font-medium text-muted">
        Versión del aviso: {{ PRIVACY_NOTICE.version }} · {{ PRIVACY_NOTICE.status }}
      </p>
    </div>
  </AppDisclosure>
</template>
