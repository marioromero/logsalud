<script setup lang="ts">
import { computed, ref } from "vue";
import { Eye, EyeOff } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    id: string;
    label: string;
    type?: string;
    placeholder?: string;
    help?: string;
    error?: string;
    required?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    autocomplete?: string;
    multiline?: boolean;
  }>(),
  {
    type: "text",
    placeholder: "",
    help: "",
    error: "",
    required: false,
    disabled: false,
    readonly: false,
    autocomplete: "off",
    multiline: false,
  },
);

const model = defineModel<string>({ default: "" });
const revealed = ref(false);
const inputType = computed(() =>
  props.type === "password" && revealed.value ? "text" : props.type,
);
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="block text-sm font-medium text-ink">
      {{ label }}<span v-if="required" class="text-[var(--color-danger)]" aria-hidden="true"> *</span>
    </label>
    <textarea
      v-if="multiline"
      :id="id"
      v-model="model"
      rows="3"
      :placeholder="placeholder"
      :required="required"
      :disabled="disabled"
      :readonly="readonly"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="error ? id + '-error' : help ? id + '-help' : undefined"
      class="min-h-24 w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted disabled:opacity-60"
      :class="error ? 'border-[var(--color-danger)]' : 'border-line'"
    />
    <div v-else class="relative">
      <input
        :id="id"
        v-model="model"
        :type="inputType"
        :placeholder="placeholder"
        :required="required"
        :disabled="disabled"
        :readonly="readonly"
        :autocomplete="autocomplete"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="error ? id + '-error' : help ? id + '-help' : undefined"
        class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted disabled:opacity-60"
        :class="[error ? 'border-[var(--color-danger)]' : 'border-line', type === 'password' ? 'pr-10' : '']"
      />
      <button
        v-if="type === 'password'"
        type="button"
        class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
        :aria-label="revealed ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        :aria-pressed="revealed"
        @click="revealed = !revealed"
      >
        <EyeOff v-if="revealed" class="size-4" aria-hidden="true" />
        <Eye v-else class="size-4" aria-hidden="true" />
      </button>
    </div>
    <p v-if="help && !error" :id="id + '-help'" class="text-xs text-muted">{{ help }}</p>
    <p v-if="error" :id="id + '-error'" class="text-xs text-[var(--color-danger)]">{{ error }}</p>
  </div>
</template>
