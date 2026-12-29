<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import type { CatalogState, Professional, Specialty } from "../Shared/catalog";
import { professionalSpecialtyIds } from "../Shared/catalog";
import type { ForcedState } from "../Shared/identity";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import { createMockCatalogAdapter } from "./adapters";

const props = withDefaults(
  defineProps<{ practiceId: string; forcedState?: ForcedState }>(),
  { forcedState: "normal" },
);
const emit = defineEmits<{ (event: "retry"): void }>();

const preview = useIdentityPreview();
const { session } = preview;
const adapter = createMockCatalogAdapter();

const catalog = ref<CatalogState | null>(null);
const loadError = ref("");
const query = ref("");
const page = ref(1);
const PAGE_SIZE = 5;
const { toast, ack, showToast, showAck, dismissToast, acknowledge } = useOperationFeedback();

const formOpen = ref(false);
const editingId = ref<string | null>(null);
const form = reactive<{ name: string; email: string; specialtyIds: string[] }>({
  name: "",
  email: "",
  specialtyIds: [],
});
const formError = ref("");
const formDiscardOpen = ref(false);

const specialtyFormOpen = ref(false);
const editingSpecialtyId = ref<string | null>(null);
const specialtyName = ref("");
const specialtyOriginalName = ref("");
const specialtyFormError = ref("");
const specialtyQuery = ref("");
const specialtyPage = ref(1);
const specialtyDiscardOpen = ref(false);
const specialtyReturnFocus = ref<"create" | "row" | null>(null);
const specialtyFocusAfterAck = ref<{ target: "create" | "row"; rowId: string | null } | null>(
  null,
);

const confirmTarget = ref<Professional | null>(null);

function load(): void {
  loadError.value = "";
  if (!session.value) {
    loadError.value = "Inicie sesión para gestionar el equipo.";
    return;
  }
  const result = adapter.load(session.value, props.practiceId, "team");
  if (result.status === "valid") {
    catalog.value = result.data;
    return;
  }
  loadError.value = result.message;
}

onMounted(load);

const professionals = computed(() => catalog.value?.professionals ?? []);
const visibleProfessionals = computed(() => professionals.value.filter((item) => !item.deleted));
const specialties = computed<Specialty[]>(() => catalog.value?.specialties ?? []);
const specialtyNameById = computed(
  () => new Map(specialties.value.map((specialty) => [specialty.id, specialty.name])),
);
const editingProfessional = computed(() =>
  editingId.value
    ? professionals.value.find((professional) => professional.id === editingId.value)
    : undefined,
);
const specialtyOptions = computed(() =>
  specialties.value.map((specialty) => ({
    value: specialty.id,
    label: specialty.name,
    ...(specialty.active ? {} : { note: "Inactiva", disabled: true }),
  })),
);
const specialtySelection = computed<string[]>({
  get: () => [...form.specialtyIds],
  set: (ids) => {
    form.specialtyIds = ids;
  },
});
const filteredSpecialties = computed(() => {
  const term = specialtyQuery.value.trim().toLowerCase();
  if (!term) {
    return specialties.value;
  }
  return specialties.value.filter((specialty) => specialty.name.toLowerCase().includes(term));
});
const specialtyPageCount = computed(() =>
  Math.max(1, Math.ceil(filteredSpecialties.value.length / PAGE_SIZE)),
);
const pagedSpecialties = computed(() => {
  const start = (specialtyPage.value - 1) * PAGE_SIZE;
  return filteredSpecialties.value.slice(start, start + PAGE_SIZE);
});
const specialtyNeedsTools = computed(
  () => specialties.value.length > PAGE_SIZE || specialtyQuery.value.trim().length > 0,
);
watch(specialtyQuery, () => {
  specialtyPage.value = 1;
});
watch(specialtyPageCount, (count) => {
  if (specialtyPage.value > count) {
    specialtyPage.value = count;
  }
});
watch(filteredSpecialties, () => {
  if (specialtyPage.value > specialtyPageCount.value) {
    specialtyPage.value = specialtyPageCount.value;
  }
});
const professionalPageCount = computed(() => pageCount.value);
function professionalSpecialtyLabel(professional: Professional): string {
  return professionalSpecialtyIds(professional)
    .map((id) => {
      const specialty = specialties.value.find((item) => item.id === id);
      return specialty ? `${specialty.name}${specialty.active ? "" : " (inactiva)"}` : "";
    })
    .filter(Boolean)
    .join(" · ");
}

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!term) {
    return visibleProfessionals.value;
  }
  return visibleProfessionals.value.filter(
    (professional) =>
      professional.name.toLowerCase().includes(term) ||
      professional.email.toLowerCase().includes(term),
  );
});

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const pagedProfessionals = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE;
  return filtered.value.slice(start, start + PAGE_SIZE);
});

watch(query, () => {
  page.value = 1;
});
watch(pageCount, (count) => {
  if (page.value > count) {
    page.value = count;
  }
});

function refreshCatalog(): void {
  if (!session.value) {
    return;
  }
  const result = adapter.load(session.value, props.practiceId, "team");
  if (result.status === "valid") {
    catalog.value = result.data;
  } else {
    loadError.value = result.message;
  }
}

const professionalFormDirty = computed(() => {
  if (editingId.value) {
    const original = editingProfessional.value;
    if (!original) {
      return true;
    }
    const originalSpecialties = professionalSpecialtyIds(original);
    return (
      form.name !== original.name ||
      form.email !== original.email ||
      form.specialtyIds.join("|") !== originalSpecialties.join("|")
    );
  }
  return Boolean(form.name.trim() || form.email.trim() || form.specialtyIds.length);
});

function startCreate(): void {
  editingId.value = null;
  form.name = "";
  form.email = "";
  form.specialtyIds = [];
  formError.value = "";
  formDiscardOpen.value = false;
  formOpen.value = true;
}

function startEdit(professional: Professional): void {
  editingId.value = professional.id;
  form.name = professional.name;
  form.email = professional.email;
  form.specialtyIds = [...professionalSpecialtyIds(professional)];
  formError.value = "";
  formDiscardOpen.value = false;
  formOpen.value = true;
}

function cancelForm(): void {
  formOpen.value = false;
  formError.value = "";
  editingId.value = null;
  formDiscardOpen.value = false;
}

function requestCancelForm(): void {
  if (professionalFormDirty.value) {
    formDiscardOpen.value = true;
    return;
  }
  cancelForm();
}

function keepFormEditing(): void {
  formDiscardOpen.value = false;
}

function discardFormDraft(): void {
  cancelForm();
}

function save(): void {
  formError.value = "";
  if (!session.value) {
    formError.value = "Inicie sesión para guardar.";
    return;
  }
  const wasEditing = Boolean(editingId.value);
  const result = adapter.saveProfessional(
    session.value,
    props.practiceId,
    { name: form.name, email: form.email, specialtyIds: [...form.specialtyIds] },
    editingId.value ?? undefined,
  );
  if (result.status !== "valid") {
    formError.value = result.message;
    return;
  }
  refreshCatalog();
  cancelForm();
  showAck({
    title: wasEditing ? "Profesional actualizado" : "Profesional creado",
    message: wasEditing ? "Profesional actualizado." : "Profesional creado.",
  });
}

function focusSpecialtyEditor(): void {
  void nextTick(() => {
    window.setTimeout(() => document.getElementById("team-specialty-name")?.focus(), 0);
  });
}

function focusSpecialtyReturn(target: "create" | "row", rowId: string | null): void {
  void nextTick(() => {
    window.setTimeout(() => {
      const row =
        target === "row" && rowId
          ? document.querySelector<HTMLElement>(
              `[data-testid="team-specialty-row"][data-specialty-id="${rowId}"] [data-testid="team-specialty-edit"]`,
            )
          : null;
      const fallback = document.querySelector<HTMLElement>('[data-testid="team-specialty-create"]');
      (row ?? fallback)?.focus();
    }, 0);
  });
}

function acknowledgeFeedback(): void {
  acknowledge();
  const pending = specialtyFocusAfterAck.value;
  specialtyFocusAfterAck.value = null;
  if (pending) {
    focusSpecialtyReturn(pending.target, pending.rowId);
  }
}

function startCreateSpecialty(): void {
  editingSpecialtyId.value = null;
  specialtyName.value = "";
  specialtyOriginalName.value = "";
  specialtyReturnFocus.value = "create";
  specialtyFormError.value = "";
  specialtyDiscardOpen.value = false;
  specialtyFormOpen.value = true;
  focusSpecialtyEditor();
}

function startEditSpecialty(specialty: Specialty): void {
  editingSpecialtyId.value = specialty.id;
  specialtyName.value = specialty.name;
  specialtyOriginalName.value = specialty.name;
  specialtyReturnFocus.value = "row";
  specialtyFormError.value = "";
  specialtyDiscardOpen.value = false;
  specialtyFormOpen.value = true;
  focusSpecialtyEditor();
}

function closeSpecialtyEditor(
  focusTarget: "create" | "row",
  rowId: string | null,
  deferFocus = false,
): void {
  specialtyFormOpen.value = false;
  specialtyFormError.value = "";
  editingSpecialtyId.value = null;
  specialtyDiscardOpen.value = false;
  if (!deferFocus) {
    focusSpecialtyReturn(focusTarget, rowId);
  }
}

function cancelSpecialtyForm(): void {
  const target = specialtyReturnFocus.value ?? "create";
  const rowId = editingSpecialtyId.value;
  const dirty = specialtyName.value !== specialtyOriginalName.value;
  if (!dirty) {
    closeSpecialtyEditor(target, rowId);
    return;
  }
  specialtyDiscardOpen.value = true;
}

function keepSpecialtyEditing(): void {
  specialtyDiscardOpen.value = false;
  focusSpecialtyEditor();
}

function discardSpecialtyDraft(): void {
  const target = specialtyReturnFocus.value ?? "create";
  const rowId = editingSpecialtyId.value;
  specialtyDiscardOpen.value = false;
  closeSpecialtyEditor(target, rowId);
}

function saveSpecialty(): void {
  specialtyFormError.value = "";
  if (!session.value) {
    specialtyFormError.value = "Inicie sesión para guardar.";
    return;
  }
  const editingId = editingSpecialtyId.value;
  const result = adapter.saveSpecialty(
    session.value,
    props.practiceId,
    { name: specialtyName.value },
    editingId ?? undefined,
  );
  if (result.status !== "valid") {
    specialtyFormError.value = result.message;
    focusSpecialtyEditor();
    return;
  }
  refreshCatalog();
  const focusTarget = editingId ? "row" : "create";
  specialtyFocusAfterAck.value = { target: focusTarget, rowId: editingId ?? null };
  closeSpecialtyEditor(focusTarget, editingId ?? null, true);
  showAck({
    title: editingId ? "Especialidad actualizada" : "Especialidad creada",
    message: editingId ? "Especialidad actualizada." : "Especialidad creada.",
  });
}

function toggleSpecialty(specialty: Specialty): void {
  if (!session.value) {
    return;
  }
  const result = adapter.setSpecialtyActive(
    session.value,
    props.practiceId,
    specialty.id,
    !specialty.active,
  );
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  refreshCatalog();
  showToast(
    result.data.active
      ? "Especialidad reactivada."
      : "Especialidad desactivada. Las asignaciones se conservan.",
  );
}

function toggleProfessional(professional: Professional): void {
  if (!session.value) {
    return;
  }
  const result = adapter.setProfessionalActive(
    session.value,
    props.practiceId,
    professional.id,
    !professional.active,
  );
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  refreshCatalog();
  showToast(
    result.data.active
      ? "Profesional reactivado."
      : "Profesional desactivado. Las asignaciones se conservan.",
  );
}

function requestDelete(professional: Professional): void {
  confirmTarget.value = professional;
}

function cancelConfirm(): void {
  confirmTarget.value = null;
}

const confirmTitle = "Eliminar profesional";
const confirmDescription = computed(() => {
  const target = confirmTarget.value;
  if (!target) {
    return "";
  }
  return `${target.name} pasará a la papelera. Sus asignaciones se conservan y deja de ser elegible. Puede restaurarlo en Administrador > Papelera.`;
});

function confirm(): void {
  const target = confirmTarget.value;
  if (!target || !session.value) {
    return;
  }
  const result = adapter.deleteProfessional(session.value, props.practiceId, target.id);
  confirmTarget.value = null;
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  refreshCatalog();
  showAck({
    title: "Profesional eliminado",
    message:
      "Profesional enviado a la papelera. Las asignaciones se conservan. Puede restaurarlo en Administrador > Papelera.",
  });
}
</script>

<template>
  <div class="space-y-4" data-testid="team-content">
    <div
      v-if="forcedState === 'loading'"
      data-testid="team-loading"
      class="rounded-xl border border-line bg-surface p-4"
      role="status"
    >
      <p class="text-sm text-muted">Cargando equipo…</p>
    </div>
    <AppAlert
      v-else-if="forcedState === 'error'"
      data-testid="team-error"
      title="No fue posible cargar el equipo"
      tone="danger"
      role="alert"
    >
      <p>Ocurrió un error al cargar el equipo. Intente nuevamente.</p>
      <AppButton data-testid="team-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert
      v-else-if="forcedState === 'forbidden'"
      data-testid="team-forbidden"
      title="Permiso denegado"
      tone="warning"
      role="alert"
    >
      <p>No tiene permisos para gestionar el equipo de esta consulta.</p>
      <AppButton data-testid="team-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert v-else-if="loadError" data-testid="team-error" title="No fue posible cargar el equipo" tone="danger">
      <p>{{ loadError }}</p>
      <AppButton data-testid="team-retry" variant="secondary" size="sm" class="mt-2" @click="load">
        Reintentar
      </AppButton>
    </AppAlert>

    <template v-else>
      <AppCard title="Especialidades">
        <div class="grid gap-3" data-testid="team-specialties">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div v-if="specialtyNeedsTools" class="min-w-0 flex-1">
              <AppField
                id="team-specialty-search"
                v-model="specialtyQuery"
                label="Buscar especialidad"
              />
            </div>
            <AppButton
              data-testid="team-specialty-create"
              size="sm"
              class="ml-auto"
              @click="startCreateSpecialty"
            >
              Nueva especialidad
            </AppButton>
          </div>

          <ul v-if="pagedSpecialties.length" class="divide-y divide-line" data-testid="team-specialty-list">
            <li
              v-for="specialty in pagedSpecialties"
              :key="specialty.id"
              data-testid="team-specialty-row"
              :data-specialty-id="specialty.id"
              :data-active="specialty.active ? 'true' : 'false'"
              class="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <p data-testid="team-specialty-row-name" class="text-sm font-medium text-ink">
                {{ specialty.name }}
              </p>
              <div class="flex flex-wrap items-center gap-2">
                <StatusBadge
                  :label="specialty.active ? 'Activa' : 'Inactiva'"
                  :tone="specialty.active ? 'active' : 'neutral'"
                  data-testid="team-specialty-status"
                />
                <AppButton
                  data-testid="team-specialty-edit"
                  variant="secondary"
                  size="sm"
                  @click="startEditSpecialty(specialty)"
                >
                  Editar
                </AppButton>
                <AppButton
                  data-testid="team-specialty-toggle"
                  variant="ghost"
                  size="sm"
                  @click="toggleSpecialty(specialty)"
                >
                  {{ specialty.active ? "Desactivar" : "Reactivar" }}
                </AppButton>
              </div>
            </li>
          </ul>
          <p v-else data-testid="team-specialties-empty" class="text-sm text-muted">
            {{
              specialties.length
                ? "Sin resultados para la búsqueda."
                : "Aún no hay especialidades."
            }}
          </p>
          <div
            v-if="specialtyNeedsTools && specialtyPageCount > 1"
            class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
          >
            <AppButton
              data-testid="team-specialty-page-prev"
              variant="ghost"
              size="sm"
              :disabled="specialtyPage <= 1"
              @click="specialtyPage -= 1"
            >
              Anterior
            </AppButton>
            <span data-testid="team-specialty-page-status">
              Página {{ specialtyPage }} de {{ specialtyPageCount }}
            </span>
            <AppButton
              data-testid="team-specialty-page-next"
              variant="ghost"
              size="sm"
              :disabled="specialtyPage >= specialtyPageCount"
              @click="specialtyPage += 1"
            >
              Siguiente
            </AppButton>
          </div>
        </div>
      </AppCard>

      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-0 flex-1">
          <AppField
            id="team-search"
            v-model="query"
            label="Buscar profesional"
            placeholder="Nombre o correo"
          />
        </div>
        <AppButton data-testid="team-create" size="sm" @click="startCreate">
          Nuevo profesional
        </AppButton>
      </div>

      <AppCard title="Profesionales">
        <ul v-if="pagedProfessionals.length" class="divide-y divide-line" data-testid="team-list">
          <li
            v-for="professional in pagedProfessionals"
            :key="professional.id"
            data-testid="team-row"
            :data-professional-id="professional.id"
            :data-active="professional.active ? 'true' : 'false'"
            class="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <div class="min-w-0">
              <p data-testid="team-row-name" class="truncate text-sm font-medium text-ink">
                {{ professional.name }}
              </p>
              <p class="truncate text-xs text-muted">{{ professional.email }}</p>
              <p
                v-if="professionalSpecialtyLabel(professional)"
                data-testid="team-row-specialties"
                class="mt-1 text-xs text-muted"
              >
                {{ professionalSpecialtyLabel(professional) }}
              </p>

            </div>
            <div class="flex flex-wrap items-center gap-2">
              <StatusBadge
                :label="professional.active ? 'Activo' : 'Inactivo'"
                :tone="professional.active ? 'active' : 'neutral'"
                data-testid="team-status"
              />
              <AppButton data-testid="team-edit" variant="secondary" size="sm" @click="startEdit(professional)">
                Editar
              </AppButton>
              <AppButton data-testid="team-toggle" variant="ghost" size="sm" @click="toggleProfessional(professional)">
                {{ professional.active ? "Desactivar" : "Reactivar" }}
              </AppButton>
              <AppButton data-testid="team-delete" variant="ghost" size="sm" @click="requestDelete(professional)">
                Eliminar
              </AppButton>
            </div>
          </li>
        </ul>
        <p v-else data-testid="team-empty" class="text-sm text-muted">
          {{ visibleProfessionals.length ? "Sin resultados para la búsqueda." : "Aún no hay profesionales en el equipo." }}
        </p>
        <div v-if="pageCount > 1" class="mt-3 flex flex-wrap items-center gap-2">
          <AppButton
            data-testid="team-page-prev"
            variant="ghost"
            size="sm"
            :disabled="page <= 1"
            aria-label="Página anterior de profesionales"
            @click="page -= 1"
          >
            Anterior
          </AppButton>
          <span data-testid="team-page-status" class="text-xs text-muted">
            Página {{ page }} de {{ pageCount }} · {{ filtered.length }} profesional(es)
          </span>
          <AppButton
            data-testid="team-page-next"
            variant="ghost"
            size="sm"
            :disabled="page >= pageCount"
            aria-label="Página siguiente de profesionales"
            @click="page += 1"
          >
            Siguiente
          </AppButton>
        </div>
      </AppCard>
    </template>

    <AppModal
      :open="formOpen"
      :title="formDiscardOpen ? 'Descartar cambios' : editingId ? 'Editar profesional' : 'Nuevo profesional'"
      bounded
      @close="requestCancelForm"
    >
      <template v-if="formDiscardOpen">
        <p class="text-sm text-ink">Hay cambios sin guardar en el profesional.</p>
      </template>
      <div v-else data-testid="team-professional-form" class="grid gap-3">
        <div class="grid gap-3 sm:grid-cols-2">
          <AppField id="team-name" v-model="form.name" label="Nombre" required />
          <AppField id="team-email" v-model="form.email" label="Correo" type="email" required />
        </div>
        <AppAutocomplete
          v-if="specialtyOptions.length"
          id="team-professional-specialties"
          v-model="specialtySelection"
          label="Especialidades"
          :options="specialtyOptions"
          :multiple="true"
          placeholder="Buscar especialidad"
        />
        <p v-if="formError" data-testid="team-form-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ formError }}
        </p>
      </div>
      <template #actions>
        <template v-if="formDiscardOpen">
          <AppButton
            data-testid="team-discard-keep"
            variant="ghost"
            size="sm"
            @click="keepFormEditing"
          >
            Seguir editando
          </AppButton>
          <AppButton
            data-testid="team-discard-confirm"
            variant="danger"
            size="sm"
            @click="discardFormDraft"
          >
            Descartar
          </AppButton>
        </template>
        <template v-else>
          <AppButton data-testid="team-cancel" variant="ghost" size="sm" @click="requestCancelForm">
            Cancelar
          </AppButton>
          <AppButton data-testid="team-save" size="sm" @click="save">
            Guardar profesional
          </AppButton>
        </template>
      </template>
    </AppModal>

    <AppModal
      :open="specialtyFormOpen"
      :title="specialtyDiscardOpen ? 'Descartar cambios' : editingSpecialtyId ? 'Editar especialidad' : 'Nueva especialidad'"
      bounded
      @close="cancelSpecialtyForm"
    >
      <template v-if="specialtyDiscardOpen">
        <p class="text-sm text-ink">Hay cambios sin guardar en la especialidad.</p>
      </template>
      <div v-else data-testid="team-specialty-form" class="grid gap-2">
        <AppField id="team-specialty-name" v-model="specialtyName" label="Nombre" required />
        <p
          v-if="specialtyFormError"
          data-testid="team-specialty-form-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ specialtyFormError }}
        </p>
      </div>
      <template #actions>
        <template v-if="specialtyDiscardOpen">
          <AppButton
            data-testid="team-specialty-discard-keep"
            variant="ghost"
            size="sm"
            @click="keepSpecialtyEditing"
          >
            Seguir editando
          </AppButton>
          <AppButton
            data-testid="team-specialty-discard-confirm"
            variant="danger"
            size="sm"
            @click="discardSpecialtyDraft"
          >
            Descartar
          </AppButton>
        </template>
        <template v-else>
          <AppButton data-testid="team-specialty-cancel" variant="ghost" size="sm" @click="cancelSpecialtyForm">
            Cancelar
          </AppButton>
          <AppButton data-testid="team-specialty-save" size="sm" @click="saveSpecialty">
            Guardar
          </AppButton>
        </template>
      </template>
    </AppModal>

    <AppModal
      :open="confirmTarget !== null"
      :title="confirmTitle"
      :description="confirmDescription"
      @close="cancelConfirm"
    >
      <template #actions>
        <AppButton data-testid="team-cancel-confirm" variant="ghost" size="sm" @click="cancelConfirm">
          Cancelar
        </AppButton>
        <AppButton data-testid="team-confirm" variant="danger" size="sm" @click="confirm">
          Confirmar
        </AppButton>
      </template>
    </AppModal>

    <AppOperationFeedback
      :toast="toast"
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledgeFeedback"
    />
  </div>
</template>
