<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { X } from "lucide-vue-next";

export interface AutocompleteOption {
  value: string;
  label: string;
  disabled?: boolean;
  note?: string;
}

const props = withDefaults(
  defineProps<{
    id: string;
    label: string;
    options: AutocompleteOption[];
    help?: string;
    error?: string;
    placeholder?: string;
    disabled?: boolean;
    loading?: boolean;
    multiple?: boolean;
  }>(),
  {
    help: "",
    error: "",
    placeholder: "Buscar…",
    disabled: false,
    loading: false,
    multiple: true,
  },
);

const model = defineModel<string[]>({ default: () => [] });

const query = ref("");
const open = ref(false);
const activeIndex = ref(-1);
const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);

interface SelectedItem {
  value: string;
  label: string;
  note: string;
  removable: boolean;
}

const selectedItems = computed<SelectedItem[]>(() =>
  (model.value ?? []).map((value) => {
    const option = props.options.find((item) => item.value === value);
    return {
      value,
      label: option?.label ?? value,
      note: option?.note ?? (option ? "" : "No disponible"),
      removable: Boolean(option) && !props.disabled && !option?.disabled,
    };
  }),
);

const suggestions = computed(() => {
  const term = query.value.trim().toLowerCase();
  return props.options.filter((option) => {
    if (option.disabled || (model.value ?? []).includes(option.value)) {
      return false;
    }
    if (!term) {
      return true;
    }
    return `${option.label} ${option.note ?? ""}`.toLowerCase().includes(term);
  });
});

const showList = computed(() => open.value && !props.disabled);

watch(suggestions, () => {
  activeIndex.value = suggestions.value.length ? 0 : -1;
});

function select(option: AutocompleteOption): void {
  if (option.disabled) {
    return;
  }
  if (props.multiple) {
    if (!(model.value ?? []).includes(option.value)) {
      model.value = [...(model.value ?? []), option.value];
    }
  } else {
    model.value = [option.value];
  }
  query.value = "";
  activeIndex.value = -1;
  open.value = false;
  void nextTick(() => input.value?.focus());
}

function remove(value: string): void {
  model.value = (model.value ?? []).filter((item) => item !== value);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    open.value = true;
    if (suggestions.value.length) {
      activeIndex.value = (activeIndex.value + 1) % suggestions.value.length;
    }
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    open.value = true;
    if (suggestions.value.length) {
      activeIndex.value =
        activeIndex.value <= 0 ? suggestions.value.length - 1 : activeIndex.value - 1;
    }
    return;
  }
  if (event.key === "Enter") {
    const option = suggestions.value[activeIndex.value];
    if (showList.value && option) {
      event.preventDefault();
      select(option);
    }
    return;
  }
  if (event.key === "Escape") {
    open.value = false;
    return;
  }
  if (event.key === "Backspace" && !query.value && props.multiple) {
    const removable = [...selectedItems.value].reverse().find((item) => item.removable);
    if (removable) {
      event.preventDefault();
      remove(removable.value);
    }
  }
}

function onInput(event: Event): void {
  query.value = (event.target as HTMLInputElement).value;
  open.value = true;
}

function onFocus(): void {
  if (!props.disabled && query.value.trim()) {
    open.value = true;
  }
}

function onDocumentPointerDown(event: PointerEvent): void {
  const target = event.target as Node | null;
  if (target && root.value?.contains(target)) {
    return;
  }
  open.value = false;
}

onMounted(() => document.addEventListener("pointerdown", onDocumentPointerDown));
onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocumentPointerDown));
</script>

<template>
  <div ref="root" class="relative space-y-1.5" :data-testid="id">
    <label :for="id + '-input'" class="block text-sm font-medium text-ink">{{ label }}</label>
    <div
      class="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border bg-surface px-2 py-1.5"
      :class="error ? 'border-[var(--color-danger)]' : 'border-line'"
      @click="input?.focus()"
    >
      <span
        v-for="item in selectedItems"
        :key="item.value"
        :data-testid="id + '-chip-' + item.value"
        class="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2 py-0.5 text-xs text-ink"
      >
        {{ item.label }}
        <span v-if="item.note" class="text-muted">· {{ item.note }}</span>
        <button
          v-if="item.removable"
          type="button"
          :data-testid="id + '-remove-' + item.value"
          class="rounded-full p-0.5 text-muted hover:text-ink"
          :aria-label="'Quitar ' + item.label"
          @click.stop="remove(item.value)"
        >
          <X class="size-3" aria-hidden="true" />
        </button>
      </span>
      <input
        :id="id + '-input'"
        ref="input"
        :data-testid="id + '-input'"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="showList"
        :aria-controls="id + '-listbox'"
        :aria-activedescendant="
          showList && suggestions[activeIndex]
            ? id + '-option-' + suggestions[activeIndex].value
            : undefined
        "
        :placeholder="selectedItems.length ? '' : placeholder"
        :disabled="disabled || loading"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="
          error ? id + '-error' : help ? id + '-help' : loading ? id + '-loading' : undefined
        "
        :value="query"
        class="min-w-24 flex-1 border-0 bg-transparent px-1 py-0.5 text-sm text-ink outline-none placeholder:text-muted disabled:opacity-60"
        @input="onInput"
        @keydown="onKeydown"
        @focus="onFocus"
      />
    </div>
    <p v-if="loading" :id="id + '-loading'" :data-testid="id + '-loading'" class="text-xs text-muted" role="status">
      Cargando opciones…
    </p>
    <p v-if="help && !error" :id="id + '-help'" class="text-xs text-muted">{{ help }}</p>
    <p v-if="error" :id="id + '-error'" :data-testid="id + '-error'" class="text-xs text-[var(--color-danger)]">
      {{ error }}
    </p>

    <ul
      v-if="showList"
      :id="id + '-listbox'"
      :data-testid="id + '-listbox'"
      role="listbox"
      class="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
    >
      <template v-if="loading">
        <li class="px-2 py-1.5 text-xs text-muted">Cargando…</li>
      </template>
      <template v-else-if="!suggestions.length">
        <li :data-testid="id + '-empty'" class="px-2 py-1.5 text-xs text-muted">
          Sin coincidencias disponibles.
        </li>
      </template>
      <template v-else>
        <li
          v-for="(option, index) in suggestions"
          :id="id + '-option-' + option.value"
          :key="option.value"
          :data-testid="id + '-option-' + option.value"
          role="option"
          :aria-selected="index === activeIndex"
          class="cursor-pointer rounded-md px-2 py-1.5 text-sm"
          :class="index === activeIndex ? 'tint-primary text-primary' : 'text-ink hover:tint-primary'"
          @click="select(option)"
        >
          {{ option.label }}
          <span v-if="option.note" class="text-xs text-muted">· {{ option.note }}</span>
        </li>
      </template>
    </ul>
  </div>
</template>
