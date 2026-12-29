<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import type { CatalogState, Professional } from "../Shared/catalog";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import { createMockCatalogAdapter } from "./adapters";

const props = defineProps<{ practiceId: string }>();

const preview = useIdentityPreview();
const { session } = preview;
const adapter = createMockCatalogAdapter();

const catalog = ref<CatalogState | null>(null);
const loadError = ref("");
const { ack, showAck, dismissToast, acknowledge } = useOperationFeedback();
const query = ref("");
const page = ref(1);
const PAGE_SIZE = 5;
const confirmTarget = ref<Professional | null>(null);

function load(): void {
  loadError.value = "";
  catalog.value = null;
  if (!session.value) {
    loadError.value = "Inicie sesión para gestionar la papelera.";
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

const deletedProfessionals = computed(
  () => catalog.value?.professionals.filter((professional) => professional.deleted) ?? [],
);

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!term) {
    return deletedProfessionals.value;
  }
  return deletedProfessionals.value.filter(
    (professional) =>
      professional.name.toLowerCase().includes(term) ||
      professional.email.toLowerCase().includes(term),
  );
});

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const pagedDeleted = computed(() => {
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
  loadError.value = "";
  if (!session.value) {
    catalog.value = null;
    loadError.value = "Inicie sesión para gestionar la papelera.";
    return;
  }
  const result = adapter.load(session.value, props.practiceId, "team");
  if (result.status === "valid") {
    catalog.value = result.data;
    return;
  }
  catalog.value = null;
  loadError.value = result.message;
}

function requestRestore(professional: Professional): void {
  confirmTarget.value = professional;
}

function cancelConfirm(): void {
  confirmTarget.value = null;
}

const confirmDescription = computed(() => {
  const target = confirmTarget.value;
  if (!target) {
    return "";
  }
  return `${target.name} volverá al equipo con su estado previo (${
    target.activeBeforeDelete ? "activo" : "inactivo"
  }).`;
});

function confirmRestore(): void {
  const target = confirmTarget.value;
  if (!target) {
    return;
  }
  if (!session.value) {
    confirmTarget.value = null;
    catalog.value = null;
    loadError.value = "Inicie sesión para restaurar.";
    return;
  }
  const result = adapter.restoreProfessional(session.value, props.practiceId, target.id);
  confirmTarget.value = null;
  if (result.status !== "valid") {
    catalog.value = null;
    loadError.value = result.message;
    return;
  }
  refreshCatalog();
  showAck({
    title: "Profesional restaurado",
    message: "Profesional restaurado con su estado previo.",
  });
}
</script>

<template>
  <section data-testid="admin-recycle-bin" class="space-y-4" aria-label="Papelera">
    <AppCard>
      <AppAlert
        v-if="loadError"
        data-testid="admin-recycle-bin-error"
        title="No fue posible cargar la papelera"
        tone="danger"
        role="alert"
      >
        <p>{{ loadError }}</p>
        <AppButton variant="secondary" size="sm" class="mt-2" @click="load">
          Reintentar
        </AppButton>
      </AppAlert>

      <template v-else>
        <AppDisclosure
          id="admin-recycle-professionals"
          title="Profesionales"
          :description="`${deletedProfessionals.length} profesional(es) eliminado(s) en esta consulta.`"
        >
          <AppField
            id="team-recycle-search"
            v-model="query"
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
              :disabled="page <= 1"
              @click="page -= 1"
            >
              Anterior
            </AppButton>
            <span data-testid="team-recycle-page" class="text-xs text-muted">
              Página {{ page }} de {{ pageCount }}
            </span>
            <AppButton
              data-testid="team-recycle-next"
              variant="ghost"
              size="sm"
              :disabled="page >= pageCount"
              @click="page += 1"
            >
              Siguiente
            </AppButton>
          </div>
        </AppDisclosure>
      </template>
    </AppCard>

    <AppModal
      :open="confirmTarget !== null"
      title="Restaurar profesional"
      :description="confirmDescription"
      @close="cancelConfirm"
    >
      <p class="text-sm text-ink">Conserva los registros y asignaciones existentes.</p>
      <template #actions>
        <AppButton data-testid="team-cancel-confirm" variant="ghost" size="sm" @click="cancelConfirm">
          Cancelar
        </AppButton>
        <AppButton data-testid="team-confirm" variant="danger" size="sm" @click="confirmRestore">
          Confirmar
        </AppButton>
      </template>
    </AppModal>

    <AppOperationFeedback :ack="ack" @dismiss-toast="dismissToast" @acknowledge="acknowledge" />
  </section>
</template>
