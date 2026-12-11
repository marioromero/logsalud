<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import AppShell from "../Layouts/AppShell.vue";
import BrandMark from "../Components/BrandMark.vue";
import ThemeToggle from "../Components/ThemeToggle.vue";
import AppButton from "../Components/AppButton.vue";
import AppField from "../Components/AppField.vue";
import AppSelect from "../Components/AppSelect.vue";
import AppChoice from "../Components/AppChoice.vue";
import AppDate from "../Components/AppDate.vue";
import FormSection from "../Components/FormSection.vue";
import FileField from "../Components/FileField.vue";
import ColorField from "../Components/ColorField.vue";
import DataTable from "../Components/DataTable.vue";
import AppCard from "../Components/AppCard.vue";
import StatusBadge from "../Components/StatusBadge.vue";
import AppTabs from "../Components/AppTabs.vue";
import AppModal from "../Components/AppModal.vue";
import AppAlert from "../Components/AppAlert.vue";
import WeekCalendar from "../Components/WeekCalendar.vue";
import PlanCard from "../Components/PlanCard.vue";
import MediaThumb from "../Components/MediaThumb.vue";
import Timeline from "../Components/Timeline.vue";
import CopyCode from "../Components/CopyCode.vue";
import { useBrand } from "../Composables/useBrand";
import type {
  CalendarSlot,
  PlanSummary,
  TableColumn,
  TableRow,
  TabItem,
  TimelineItem,
} from "../Types";

const controls = [
  { id: "brand", label: "Marca" },
  { id: "layout", label: "Layout" },
  { id: "button", label: "Botones" },
  { id: "field", label: "Campos" },
  { id: "select", label: "Selección" },
  { id: "choice", label: "Elección" },
  { id: "date_time", label: "Fecha y hora" },
  { id: "form_structure", label: "Formularios" },
  { id: "upload", label: "Carga de archivos" },
  { id: "color_picker", label: "Color institucional" },
  { id: "table", label: "Tabla" },
  { id: "card", label: "Tarjetas" },
  { id: "status", label: "Estados" },
  { id: "tabs", label: "Pestañas" },
  { id: "overlay", label: "Diálogo" },
  { id: "feedback", label: "Mensajes" },
  { id: "calendar", label: "Agenda" },
  { id: "plan_cards", label: "Planes" },
  { id: "media", label: "Adjuntos" },
  { id: "timeline", label: "Actividad" },
  { id: "link_code", label: "Enlace y código" },
];

const brand = useBrand();
const brandInput = brand.input;
const brandErrors = brand.errors;
const brandPreviews = brand.previews;
const brandStatus = ref("");

function applyBrandColors(): void {
  brandStatus.value = brand.apply()
    ? "Colores institucionales aplicados con contraste derivado en ambos temas."
    : "Corrija los valores HEX antes de aplicar.";
}

function resetBrandColors(): void {
  brand.reset();
  brandStatus.value = "Valores y aplicación restaurados a los predeterminados.";
}

const form = reactive({
  patient: "",
  email: "",
  phone: "",
  password: "",
  notes: "",
  service: "",
  consent: false,
  reminders: false,
  contact: "",
  date: "",
  time: "",
  rangeStart: "",
  rangeEnd: "",
  code: "",
});

const serviceOptions = [
  { value: "kinesiologia", label: "Kinesiología" },
  { value: "masoterapia", label: "Masoterapia" },
  { value: "rehabilitacion", label: "Rehabilitación" },
];

const columns: TableColumn[] = [
  { key: "patient", label: "Paciente" },
  { key: "time", label: "Hora" },
  { key: "status", label: "Estado" },
];
const rows: TableRow[] = [
  { id: "1", patient: "Paciente sintético A", time: "09:00", status: "Confirmada" },
  { id: "2", patient: "Paciente sintético B", time: "10:30", status: "En atención" },
  { id: "3", patient: "Paciente sintético C", time: "12:00", status: "Cancelada" },
  { id: "4", patient: "Paciente sintético D", time: "15:00", status: "Confirmada" },
];

const tabs: TabItem[] = [
  { id: "summary", label: "Resumen" },
  { id: "notes", label: "Notas" },
  { id: "files", label: "Archivos" },
];
const activeTab = ref("summary");

const modalOpen = ref(false);
const modalTone = ref<"default" | "danger">("default");
const modalTitle = computed(() =>
  modalTone.value === "danger" ? "Confirmar cancelación de sesión" : "Confirmar acción",
);

function openModal(tone: "default" | "danger"): void {
  modalTone.value = tone;
  modalOpen.value = true;
}

const days = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const slots: CalendarSlot[] = [
  { id: "s1", day: "Lun", time: "09:00", state: "free", now: true },
  { id: "s2", day: "Lun", time: "10:00", state: "busy" },
  { id: "s3", day: "Mar", time: "09:00", state: "free" },
  { id: "s4", day: "Mar", time: "10:00", state: "blocked" },
  { id: "s5", day: "Mié", time: "09:00", state: "busy" },
  { id: "s6", day: "Mié", time: "10:00", state: "free" },
  { id: "s7", day: "Jue", time: "09:00", state: "free" },
  { id: "s8", day: "Vie", time: "10:00", state: "free" },
  { id: "s9", day: "Sáb", time: "11:00", state: "blocked" },
];
const calendarSelected = ref<string | null>(null);
const calendarSelectedLabel = computed(() => {
  const slot = slots.find((item) => item.id === calendarSelected.value);
  return slot ? `${slot.day} ${slot.time}` : "Ninguno";
});

const plans = ref<PlanSummary[]>([
  { id: "p1", name: "Plan lumbar", sessions: 10, progress: 40 },
  { id: "p2", name: "Rehabilitación hombro", sessions: 8, progress: 75 },
  { id: "p3", name: "Plan cervical", sessions: 6, progress: 0 },
]);
const planOrder = computed(() => plans.value.map((plan) => plan.name).join(" · "));

function movePlan(index: number, delta: number): void {
  const target = index + delta;
  if (target < 0 || target >= plans.value.length) {
    return;
  }
  const [item] = plans.value.splice(index, 1);
  if (item) {
    plans.value.splice(target, 0, item);
  }
}

const activity: TimelineItem[] = [
  {
    id: "a1",
    date: "2026-12-10 09:12",
    user: "Profesional sintético",
    action: "Sesión registrada",
    status: "Completada",
  },
  {
    id: "a2",
    date: "2026-12-10 10:05",
    user: "Administración sintética",
    action: "Cambio de agenda registrado",
    status: "Confirmado",
  },
];

const toastVisible = ref(false);
const retryState = ref<"idle" | "loading" | "done">("idle");

function retry(): void {
  retryState.value = "loading";
  window.setTimeout(() => (retryState.value = "done"), 500);
}
</script>

<template>
  <AppShell>
    <template #brand>
      <div class="flex min-w-0 items-center gap-3">
        <span class="shrink-0 rounded-md bg-white px-2 py-1">
          <BrandMark data-testid="wordmark" />
        </span>
        <span class="hidden truncate text-xs text-muted sm:inline">Master kit · catálogo sintético</span>
      </div>
    </template>
    <template #actions>
      <ThemeToggle />
    </template>
    <template #sidebar="{ close }">
      <nav class="space-y-1 text-sm" aria-label="Secciones del master kit">
        <a
          v-for="control in controls"
          :key="control.id"
          :href="'#control-' + control.id"
          class="block rounded-md px-2 py-1 text-muted hover:tint-primary hover:text-ink"
          @click="close"
        >
          {{ control.label }}
        </a>
      </nav>
    </template>

    <div class="space-y-6">
      <header class="space-y-1">
        <h1 data-testid="gallery-title" class="text-2xl font-semibold text-ink">Master kit LogSalud</h1>
        <p class="text-sm text-muted">
          Catálogo de controles reutilizables, estados y temas claro/oscuro con datos sintéticos. Sin flujos de producto, backend real ni datos clínicos.
        </p>
      </header>

      <section id="control-brand" data-control="brand" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Marca</h2>
        <AppCard title="Wordmark LogSalud" caption="Cabin Medium 500, minúsculas, sin icono; soporte neutro cuando el contraste lo requiere.">
          <div class="flex flex-wrap items-center gap-6">
            <span class="rounded-md bg-white px-3 py-2"><BrandMark class="text-3xl" /></span>
            <span class="rounded-md bg-[#162330] px-3 py-2"><BrandMark class="text-xl" /></span>
            <BrandMark class="text-base" />
          </div>
        </AppCard>
        <AppCard title="Logo de la consulta" caption="Proporciones permitidas sin recorte ni deformación; caja de referencia 180×72 px.">
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <div class="flex aspect-[5/2] items-center justify-center rounded-lg border border-dashed border-line tint-primary text-xs font-medium text-primary">
                Logo 5:2
              </div>
              <p class="mt-1 text-xs text-muted">Horizontal recomendado · 1000×400 px</p>
            </div>
            <div>
              <div class="flex aspect-square items-center justify-center rounded-lg border border-dashed border-line tint-primary text-xs font-medium text-primary">
                Logo 1:1
              </div>
              <p class="mt-1 text-xs text-muted">Cuadrado · sin deformar</p>
            </div>
            <div>
              <div class="flex aspect-[2/3] items-center justify-center rounded-lg border border-dashed border-line tint-primary text-xs font-medium text-primary">
                Logo 2:3
              </div>
              <p class="mt-1 text-xs text-muted">Vertical · contain proporcional</p>
            </div>
          </div>
        </AppCard>
      </section>

      <section id="control-layout" data-control="layout" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Layout</h2>
        <AppCard title="Contenedor de aplicación" caption="Navegación plegable en escritorio y menú móvil accesible; contenido público sin sidebar." accent="primary">
          <div class="grid gap-2 sm:grid-cols-[140px_1fr]">
            <div class="rounded-lg border border-line tint-primary p-2 text-xs text-primary">Navegación</div>
            <div class="rounded-lg border border-line bg-canvas p-2 text-xs text-muted">Contenido responsive</div>
          </div>
          <p class="mt-2 text-xs text-muted">Use el botón de menú en móvil o el control de plegado en escritorio.</p>
        </AppCard>
      </section>

      <section id="control-button" data-control="button" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Botones</h2>
        <AppCard>
          <div class="flex flex-wrap items-center gap-2">
            <AppButton>Primario</AppButton>
            <AppButton variant="secondary">Secundario</AppButton>
            <AppButton variant="ghost">Discreto</AppButton>
            <AppButton variant="danger">Destructivo</AppButton>
            <AppButton disabled>Deshabilitado</AppButton>
            <AppButton loading>Cargando</AppButton>
            <AppButton size="sm">Pequeño</AppButton>
          </div>
        </AppCard>
      </section>

      <section id="control-field" data-control="field" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Campos</h2>
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-2">
            <AppField id="field-name" v-model="form.patient" label="Nombre" placeholder="Nombre sintético" required help="Texto de ayuda" />
            <AppField id="field-email" v-model="form.email" label="Correo" type="email" placeholder="paciente@example.test" />
            <AppField id="field-password" v-model="form.password" label="Contraseña" type="password" help="Muestra u oculta el valor." />
            <AppField id="field-notes" v-model="form.notes" label="Notas" multiline placeholder="Texto largo sintético" />
            <AppField id="field-error" :model-value="''" label="RUT" error="Formato inválido (demostración)" />
            <AppField id="field-readonly" :model-value="'Valor de solo lectura'" label="Solo lectura" readonly />
            <AppField id="field-disabled" :model-value="''" label="Deshabilitado" disabled />
            <AppField id="field-phone" v-model="form.phone" label="Teléfono" type="tel" placeholder="+56 9 0000 0000" />
          </div>
        </AppCard>
      </section>

      <section id="control-select" data-control="select" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Selección</h2>
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-2">
            <AppSelect id="select-service" v-model="form.service" label="Servicio" :options="serviceOptions" required help="Teclado nativo disponible." />
            <AppSelect id="select-empty" label="Sin opciones" :options="[]" help="Estado vacío" />
            <AppSelect id="select-loading" label="Cargando" :options="serviceOptions" loading />
            <AppSelect id="select-error" label="Con error" :options="serviceOptions" error="Seleccione un servicio válido" />
            <AppSelect id="select-disabled" label="Deshabilitado" :options="serviceOptions" disabled />
          </div>
        </AppCard>
      </section>

      <section id="control-choice" data-control="choice" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Elección</h2>
        <AppCard>
          <div class="space-y-3">
            <AppChoice id="choice-consent" v-model="form.consent" label="Consentimiento informado" help="Voluntario y no premarcado." />
            <AppChoice id="choice-reminders" v-model="form.reminders" label="Recordatorios por correo" kind="switch" />
            <fieldset class="space-y-2">
              <legend class="text-sm text-ink">Preferencia de contacto</legend>
              <AppChoice id="choice-email" v-model="form.contact" kind="radio" name="contact" value="email" label="Correo" />
              <AppChoice id="choice-phone" v-model="form.contact" kind="radio" name="contact" value="phone" label="Teléfono" />
            </fieldset>
            <AppChoice id="choice-disabled" :model-value="false" label="Opción deshabilitada" disabled />
            <AppChoice id="choice-error" :model-value="false" label="Debe aceptar para continuar" error="Campo obligatorio (demostración)" />
          </div>
        </AppCard>
      </section>

      <section id="control-date_time" data-control="date_time" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Fecha y hora</h2>
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-3">
            <AppDate id="date-main" v-model="form.date" label="Fecha" />
            <AppDate id="time-main" v-model="form.time" type="time" label="Hora" />
            <AppDate id="datetime-main" v-model="form.date" type="datetime-local" label="Fecha y hora" />
            <AppDate id="range-start" v-model="form.rangeStart" label="Rango desde" min="2026-12-01" max="2026-12-31" />
            <AppDate id="range-end" v-model="form.rangeEnd" label="Rango hasta" min="2026-12-01" max="2026-12-31" />
            <AppDate id="date-error" :model-value="''" label="Fecha no disponible" error="Seleccione otro día" />
          </div>
        </AppCard>
      </section>

      <section id="control-form_structure" data-control="form_structure" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Formularios</h2>
        <FormSection legend="Datos del paciente" step="Paso 1 de 2" description="Agrupación y resumen de validación.">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppField id="form-name" v-model="form.patient" label="Nombre" />
            <AppField id="form-email" v-model="form.email" label="Correo" type="email" />
          </div>
          <div class="flex justify-end gap-2">
            <AppButton variant="ghost">Cancelar</AppButton>
            <AppButton>Guardar</AppButton>
          </div>
        </FormSection>
        <FormSection legend="Resumen de validación" description="Ejemplo de errores agrupados." error="Revise los campos marcados antes de continuar.">
          <AppField id="form-rut" :model-value="''" label="RUT" error="Formato inválido" />
        </FormSection>
      </section>

      <section id="control-upload" data-control="upload" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Carga de archivos</h2>
        <AppCard>
          <FileField id="upload-logo" label="Logo de la consulta" help="PNG, JPEG o WebP hasta 2 MB. Vista previa local; no se sube ningún archivo." />
        </AppCard>
      </section>

      <section id="control-color_picker" data-control="color_picker" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Color institucional</h2>
        <AppCard title="Acentos dinámicos" caption="HEX validado; se derivan texto, borde, foco y foreground accesibles para cada tema.">
          <div class="grid gap-4 sm:grid-cols-2">
            <ColorField id="color-primary" v-model="brandInput.primary" label="Color primario" :error="brandErrors.primary" help="Predeterminado #396c91." />
            <ColorField id="color-secondary" v-model="brandInput.secondary" label="Color secundario" :error="brandErrors.secondary" help="Predeterminado #a94f39." />
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <AppButton size="sm" @click="applyBrandColors">Aplicar colores</AppButton>
            <AppButton size="sm" variant="ghost" @click="resetBrandColors">Restaurar predeterminados</AppButton>
            <span data-testid="brand-status" class="text-xs text-muted" role="status">{{ brandStatus }}</span>
          </div>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <div
              v-for="preview in [brandPreviews.light, brandPreviews.dark]"
              :key="preview.theme"
              :data-testid="'brand-preview-' + preview.theme"
              class="space-y-2 rounded-lg border border-line p-3"
              :style="preview.style"
            >
              <p class="text-xs font-medium text-muted">
                {{ preview.theme === "light" ? "Tema claro" : "Tema oscuro" }}
              </p>
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="rounded px-2 py-1 text-sm"
                  :style="{ backgroundColor: preview.tokens.brandPrimary, color: preview.tokens.primaryInk }"
                >
                  Acción
                </span>
                <span
                  class="rounded border px-2 py-1 text-xs"
                  :style="{ borderColor: preview.tokens.primaryLine, color: preview.tokens.primary }"
                >
                  Texto de acento
                </span>
                <span
                  class="size-5 rounded-full border"
                  :style="{ backgroundColor: preview.tokens.brandSecondary, borderColor: preview.tokens.secondaryLine }"
                  aria-hidden="true"
                />
              </div>
              <p class="text-xs" :style="{ color: preview.tokens.muted }">
                Texto primario {{ preview.primaryContrast.toFixed(2) }}:1 · borde {{ preview.borderContrast.toFixed(2) }}:1
              </p>
            </div>
          </div>
        </AppCard>
      </section>

      <section id="control-table" data-control="table" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Tabla</h2>
        <DataTable
          :columns="columns"
          :rows="rows"
          searchable
          filter-key="status"
          :page-size="2"
        />
        <div class="grid gap-3 sm:grid-cols-3">
          <DataTable :columns="columns" :rows="[]" empty-label="Sin registros" />
          <DataTable :columns="columns" :rows="[]" loading />
          <DataTable :columns="columns" :rows="[]" error="No fue posible cargar la tabla" />
        </div>
      </section>

      <section id="control-card" data-control="card" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Tarjetas</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <AppCard title="Sesiones" metric="24" accent="primary" caption="Este mes" />
          <AppCard title="Pendientes" metric="3" accent="secondary" />
          <AppCard title="Completadas" metric="21" highlight />
          <AppCard title="Seleccionada" metric="8" selected caption="Estado seleccionado" />
          <AppCard title="Sin datos" metric="0" caption="Estado cero" />
          <AppCard title="En pausa" metric="—" caption="Pendiente de programación" />
        </div>
      </section>

      <section id="control-status" data-control="status" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Estados</h2>
        <AppCard>
          <div class="flex flex-wrap gap-2">
            <StatusBadge label="Confirmada" tone="success" />
            <StatusBadge label="En atención" tone="info" />
            <StatusBadge label="Completada" tone="success" />
            <StatusBadge label="Cancelada" tone="danger" />
            <StatusBadge label="No asistió" tone="warning" />
            <StatusBadge label="Activo" tone="success" />
            <StatusBadge label="Pausa" tone="neutral" />
          </div>
        </AppCard>
      </section>

      <section id="control-tabs" data-control="tabs" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Pestañas</h2>
        <AppCard>
          <AppTabs v-model="activeTab" :tabs="tabs" label="Secciones de la ficha">
            <template #default="{ active }">
              <p v-if="active === 'summary'">Resumen sintético de la atención.</p>
              <p v-else-if="active === 'notes'">Notas de demostración, sin datos clínicos reales.</p>
              <p v-else>Archivos de ejemplo.</p>
            </template>
          </AppTabs>
        </AppCard>
      </section>

      <section id="control-overlay" data-control="overlay" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Diálogo</h2>
        <AppCard>
          <div class="flex flex-wrap gap-2">
            <AppButton data-testid="modal-trigger" @click="openModal('default')">Abrir diálogo</AppButton>
            <AppButton variant="danger" @click="openModal('danger')">Abrir diálogo destructivo</AppButton>
          </div>
        </AppCard>
        <AppModal :open="modalOpen" :title="modalTitle" :tone="modalTone" description="Demostración de diálogo modal con foco atrapado, Escape y retorno de foco." @close="modalOpen = false">
          <p class="text-sm text-muted">Esta acción es ilustrativa y no modifica datos.</p>
          <template #actions>
            <AppButton variant="ghost" @click="modalOpen = false">Volver</AppButton>
            <AppButton :variant="modalTone === 'danger' ? 'danger' : 'primary'" @click="modalOpen = false">Confirmar</AppButton>
          </template>
        </AppModal>
      </section>

      <section id="control-feedback" data-control="feedback" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Mensajes</h2>
        <div class="grid gap-2 sm:grid-cols-2">
          <AppAlert title="Información" tone="info">Mensaje informativo sintético.</AppAlert>
          <AppAlert title="Éxito" tone="success">Operación completada.</AppAlert>
          <AppAlert title="Advertencia" tone="warning">Revise los datos ingresados.</AppAlert>
          <AppAlert title="Error" tone="danger" role="alert">No fue posible completar la acción.</AppAlert>
          <AppAlert title="Sin permiso" tone="warning" role="alert">No tiene permisos para esta sección.</AppAlert>
          <AppAlert title="Sin datos" tone="neutral">Aún no hay actividad registrada.</AppAlert>
        </div>
        <AppCard title="Estados de carga y recuperación" caption="Ejemplos aislados; no ejecutan operaciones reales.">
          <div class="space-y-2">
            <div class="h-4 w-2/3 animate-pulse rounded bg-canvas" aria-label="Esqueleto de carga" />
            <div class="flex flex-wrap items-center gap-2">
              <AppButton size="sm" @click="toastVisible = true">Mostrar aviso</AppButton>
              <AppButton size="sm" variant="ghost" :loading="retryState === 'loading'" @click="retry">Reintentar</AppButton>
              <span v-if="retryState === 'done'" class="text-xs text-[var(--color-success)]" role="status">Reintento completado.</span>
            </div>
            <AppAlert v-if="toastVisible" title="Aviso" tone="info" role="status">
              Aviso temporal ilustrativo.
              <button type="button" class="ml-2 underline" @click="toastVisible = false">Cerrar</button>
            </AppAlert>
          </div>
        </AppCard>
      </section>

      <section id="control-calendar" data-control="calendar" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Agenda</h2>
        <AppCard title="Semana sintética" caption="Agrupada por día; sólo los horarios libres son seleccionables.">
          <WeekCalendar v-model="calendarSelected" :days="days" :slots="slots" />
          <p class="mt-3 text-sm text-ink" data-testid="calendar-selected">
            Seleccionado: <strong>{{ calendarSelectedLabel }}</strong>
          </p>
        </AppCard>
      </section>

      <section id="control-plan_cards" data-control="plan_cards" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Planes</h2>
        <AppCard title="Movimiento local" caption="Reordenamiento por botones o Alt+↑/↓; sin arrastre obligatorio.">
          <div class="grid gap-3 sm:grid-cols-2" data-testid="plan-list">
            <PlanCard
              v-for="(plan, index) in plans"
              :key="plan.id"
              :plan="plan"
              moveable
              :can-move-up="index > 0"
              :can-move-down="index < plans.length - 1"
              @move="movePlan(index, $event)"
            />
          </div>
          <p class="mt-2 text-xs text-muted" data-testid="plan-order">{{ planOrder }}</p>
        </AppCard>
      </section>

      <section id="control-media" data-control="media" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Adjuntos</h2>
        <AppCard>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MediaThumb name="estudio.png" kind="image" />
            <MediaThumb name="informe.pdf" kind="document" shared />
            <MediaThumb name="cargando.png" kind="image" state="loading" />
            <MediaThumb name="error.pdf" kind="document" state="error" />
          </div>
        </AppCard>
      </section>

      <section id="control-timeline" data-control="timeline" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Actividad</h2>
        <AppCard>
          <Timeline :items="activity" />
        </AppCard>
      </section>

      <section id="control-link_code" data-control="link_code" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Enlace y código</h2>
        <AppCard>
          <div class="space-y-4">
            <CopyCode label="Enlace de invitación" value="https://example.test/invitacion/demo" />
            <div class="grid gap-4 sm:grid-cols-2">
              <AppField id="code-incomplete" v-model="form.code" label="Código incompleto" placeholder="000000" error="El código debe tener 6 dígitos" />
              <AppField id="code-valid" :model-value="'482913'" label="Código válido (ilustrativo)" help="No verifica servicios reales." />
              <AppField id="code-expired" :model-value="'111111'" label="Código expirado" error="Solicite un nuevo código" />
              <div class="space-y-2">
                <p class="text-sm font-medium text-ink">Reenvío</p>
                <AppButton disabled>Reenviar código</AppButton>
                <p class="text-xs text-muted">Deshabilitado durante la espera ilustrativa.</p>
              </div>
            </div>
          </div>
        </AppCard>
      </section>
    </div>

    <template #footer>
      <span>Servicio implementado por </span>
      <span class="rounded bg-white px-1.5 py-0.5"><BrandMark class="text-sm" /></span>
    </template>
  </AppShell>
</template>
