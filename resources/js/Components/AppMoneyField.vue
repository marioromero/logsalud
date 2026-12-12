<script setup lang="ts">
import { ref, watch } from "vue";
import { formatClp, parseClp } from "../Composables/formatClp";

const props = withDefaults(
  defineProps<{
    id: string;
    label: string;
    help?: string;
    error?: string;
    disabled?: boolean;
    required?: boolean;
  }>(),
  { help: "", error: "", disabled: false, required: false },
);

const model = defineModel<number>({ default: 0 });
const emit = defineEmits<{ (event: "validation", error: string | null): void }>();
const text = ref(formatClp(model.value));
const localError = ref("");
const focused = ref(false);
const INVALID_MESSAGE = "Ingrese un monto en CLP válido (entero mayor o igual a 0).";

watch(model, (value) => {
  if (!focused.value) {
    text.value = formatClp(value);
  }
});

function onInput(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  text.value = value;
  const parsed = parseClp(value);
  if (parsed === null) {
    localError.value = INVALID_MESSAGE;
    emit("validation", INVALID_MESSAGE);
    return;
  }
  localError.value = "";
  emit("validation", null);
  model.value = parsed;
}

function onFocus(): void {
  focused.value = true;
}

function onBlur(): void {
  focused.value = false;
  const parsed = parseClp(text.value);
  if (parsed === null) {
    localError.value = INVALID_MESSAGE;
    emit("validation", INVALID_MESSAGE);
    return;
  }
  localError.value = "";
  emit("validation", null);
  model.value = parsed;
  text.value = formatClp(parsed);
}
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="block text-sm font-medium text-ink">
      {{ label }}<span v-if="required" class="text-[var(--color-danger)]" aria-hidden="true"> *</span>
    </label>
    <input
      :id="id"
      :data-testid="id"
      type="text"
      inputmode="numeric"
      :value="text"
      :disabled="disabled"
      :required="required"
      :aria-invalid="localError || error ? 'true' : undefined"
      :aria-describedby="localError || error ? id + '-error' : help ? id + '-help' : undefined"
      class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted disabled:opacity-60"
      :class="localError || error ? 'border-[var(--color-danger)]' : 'border-line'"
      @input="onInput"
      @focus="onFocus"
      @blur="onBlur"
    />
    <p v-if="help && !localError && !error" :id="id + '-help'" class="text-xs text-muted">{{ help }}</p>
    <p
      v-if="localError || error"
      :id="id + '-error'"
      :data-testid="id + '-error'"
      class="text-xs text-[var(--color-danger)]"
    >
      {{ localError || error }}
    </p>
  </div>
</template>
