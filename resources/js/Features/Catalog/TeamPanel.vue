<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import FormSection from "../../Components/FormSection.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import type { CatalogState, Professional } from "../Shared/catalog";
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
const notice = ref("");

const formOpen = ref(false);
const editingId = ref<string | null>(null);
const form = reactive({ name: "", email: "" });
const formError = ref("");

type ConfirmAction = "toggle" | "delete" | "restore";
const confirmTarget = ref<Professional | null>(null);
const confirmAction = ref<ConfirmAction>("toggle");

const recycleQuery = ref("");
const recyclePage = ref(1);
const RECYCLE_PAGE_SIZE = 5;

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
const deletedProfessionals = computed(() => professionals.value.filter((item) => item.deleted));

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

const filteredDeleted = computed(() => {
  const term = recycleQuery.value.trim().toLowerCase();
  if (!term) {
    return deletedProfessionals.value;
  }
  return deletedProfessionals.value.filter(
    (professional) =>
      professional.name.toLowerCase().includes(term) ||
      professional.email.toLowerCase().includes(term),
  );
});
const recyclePageCount = computed(() =>
  Math.max(1, Math.ceil(filteredDeleted.value.length / RECYCLE_PAGE_SIZE)),
);
const pagedDeleted = computed(() => {
  const start = (recyclePage.value - 1) * RECYCLE_PAGE_SIZE;
  return filteredDeleted.value.slice(start, start + RECYCLE_PAGE_SIZE);
});

watch(recycleQuery, () => {
  recyclePage.value = 1;
});
watch(recyclePageCount, (count) => {
  if (recyclePage.value > count) {
    recyclePage.value = count;
  }
});

function isReferenced(professionalId: string): boolean {
  return (catalog.value?.assignments ?? []).some(
    (assignment) => assignment.professionalId === professionalId,
  );
}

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

function startCreate(): void {
  editingId.value = null;
  form.name = "";
  form.email = "";
  formError.value = "";
  formOpen.value = true;
}

function startEdit(professional: Professional): void {
  editingId.value = professional.id;
  form.name = professional.name;
  form.email = professional.email;
  formError.value = "";
  formOpen.value = true;
}

function cancelForm(): void {
  formOpen.value = false;
  formError.value = "";
  editingId.value = null;
}

function save(): void {
  formError.value = "";
  notice.value = "";
  if (!session.value) {
    formError.value = "Inicie sesión para guardar.";
    return;
  }
  const result = adapter.saveProfessional(
    session.value,
    props.practiceId,
    { name: form.name, email: form.email },
    editingId.value ?? undefined,
  );
  if (result.status !== "valid") {
    formError.value = result.message;
    return;
  }
  refreshCatalog();
  notice.value = editingId.value ? "Profesional actualizado." : "Profesional creado.";
  formOpen.value = false;
  editingId.value = null;
}

function requestToggle(professional: Professional): void {
  confirmTarget.value = professional;
  confirmAction.value = "toggle";
}

function requestDelete(professional: Professional): void {
  confirmTarget.value = professional;
  confirmAction.value = "delete";
}

function requestRestore(professional: Professional): void {
  confirmTarget.value = professional;
  confirmAction.value = "restore";
}

function cancelConfirm(): void {
  confirmTarget.value = null;
}

const confirmTitle = computed(() => {
  if (confirmAction.value === "delete") {
    return "Eliminar profesional";
  }
  if (confirmAction.value === "restore") {
    return "Restaurar profesional";
  }
  return "Confirmar cambio de estado";
});

const confirmDescription = computed(() => {
  const target = confirmTarget.value;
  if (!target) {
    return "";
  }
  if (confirmAction.value === "delete") {
    return `${target.name} pasará a la papelera. Sus asignaciones se conservan y deja de ser elegible.`;
  }
  if (confirmAction.value === "restore") {
    return `${target.name} volverá al equipo con su estado previo (${
      target.activeBeforeDelete ? "activo" : "inactivo"
    }).`;
  }
  return `${target.name}: ${target.active ? "se desactivará" : "se reactivará"} en el equipo.`;
});

function confirm(): void {
  const target = confirmTarget.value;
  if (!target || !session.value) {
    return;
  }
  const action = confirmAction.value;
  const result =
    action === "delete"
      ? adapter.deleteProfessional(session.value, props.practiceId, target.id)
      : action === "restore"
        ? adapter.restoreProfessional(session.value, props.practiceId, target.id)
        : adapter.setProfessionalActive(session.value, props.practiceId, target.id, !target.active);
  confirmTarget.value = null;
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  refreshCatalog();
  notice.value =
    action === "delete"
      ? "Profesional enviado a la papelera. Las asignaciones se conservan."
      : action === "restore"
        ? "Profesional restaurado con su estado previo."
        : result.data.active
          ? "Profesional reactivado."
          : "Profesional desactivado. Las asignaciones se conservan.";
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
      <p>No tiene permisos para gestionar el equipo de esta práctica.</p>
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

      <FormSection
        v-if="formOpen"
        legend="Datos del profesional"
        description="Datos de contacto para la gestión interna del equipo."
      >
        <div class="grid gap-3 sm:grid-cols-2">
          <AppField id="team-name" v-model="form.name" label="Nombre" required />
          <AppField id="team-email" v-model="form.email" label="Correo" type="email" required />
        </div>
        <p v-if="formError" data-testid="team-form-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ formError }}
        </p>
        <div class="flex flex-wrap gap-2">
          <AppButton data-testid="team-save" size="sm" @click="save">
            Guardar profesional
          </AppButton>
          <AppButton data-testid="team-cancel" variant="ghost" size="sm" @click="cancelForm">
            Cancelar
          </AppButton>
        </div>
      </FormSection>

      <p v-if="notice" data-testid="team-notice" class="text-xs text-[var(--color-success)]" role="status">
        {{ notice }}
      </p>

      <AppCard title="Profesionales" caption="Equipo activo de la práctica.">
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
                v-if="isReferenced(professional.id)"
                data-testid="team-referenced"
                class="mt-1 text-xs text-primary"
              >
                Referenciado en asignaciones de tratamientos.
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
              <AppButton data-testid="team-toggle" variant="ghost" size="sm" @click="requestToggle(professional)">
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
        <div class="mt-3 flex flex-wrap items-center gap-2">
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
        <p class="mt-3 text-xs text-muted" data-testid="team-no-delete">
          La eliminación es reversible: no se borran físicamente los registros ni sus asignaciones.
        </p>
      </AppCard>

      <AppDisclosure
        id="team-recycle"
        title="Papelera de profesionales"
        :description="`${deletedProfessionals.length} profesional(es) eliminado(s) en esta práctica.`"
      >
        <AppField
          id="team-recycle-search"
          v-model="recycleQuery"
          label="Buscar en la papelera"
          placeholder="Nombre o correo"
        />
        <ul v-if="pagedDeleted.length" class="divide-y divide-line" data-testid="team-recycle-list">
          <li
            v-for="professional in pagedDeleted"
            :key="professional.id"
            data-testid="team-recycle-row"
            :data-professional-id="professional.id"
            class="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-ink">{{ professional.name }}</p>
              <p class="truncate text-xs text-muted">{{ professional.email }}</p>
              <p class="mt-1 text-xs text-muted" data-testid="team-recycle-prior">
                Eliminado · se restaurará como {{ professional.activeBeforeDelete ? "activo" : "inactivo" }}
              </p>
            </div>
            <AppButton
              data-testid="team-recycle-restore"
              variant="secondary"
              size="sm"
              @click="requestRestore(professional)"
            >
              Restaurar
            </AppButton>
          </li>
        </ul>
        <p v-else data-testid="team-recycle-empty" class="text-sm text-muted">
          {{ deletedProfessionals.length ? "Sin resultados en la papelera." : "La papelera está vacía." }}
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <AppButton
            data-testid="team-recycle-prev"
            variant="ghost"
            size="sm"
            :disabled="recyclePage <= 1"
            @click="recyclePage -= 1"
          >
            Anterior
          </AppButton>
          <span data-testid="team-recycle-page" class="text-xs text-muted">
            Página {{ recyclePage }} de {{ recyclePageCount }}
          </span>
          <AppButton
            data-testid="team-recycle-next"
            variant="ghost"
            size="sm"
            :disabled="recyclePage >= recyclePageCount"
            @click="recyclePage += 1"
          >
            Siguiente
          </AppButton>
        </div>
      </AppDisclosure>
    </template>

    <AppModal
      :open="confirmTarget !== null"
      :title="confirmTitle"
      :description="confirmDescription"
      @close="cancelConfirm"
    >
      <p class="text-sm text-ink">
        {{
          confirmAction === "delete"
            ? "El profesional saldrá de las listas, búsquedas y nuevas asignaciones. Sus vínculos históricos se conservan y puede restaurarse desde la papelera."
            : "Esta acción conserva los registros y asignaciones existentes."
        }}
      </p>
      <template #actions>
        <AppButton data-testid="team-cancel-confirm" variant="ghost" size="sm" @click="cancelConfirm">
          Cancelar
        </AppButton>
        <AppButton data-testid="team-confirm" variant="danger" size="sm" @click="confirm">
          Confirmar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>
