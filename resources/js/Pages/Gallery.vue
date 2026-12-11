<script setup lang="ts">
import { reactive, ref } from "vue";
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
import type { CalendarSlot, PlanSummary, TabItem, TimelineItem } from "../Types";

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

const form = reactive({
  patient: "",
  email: "",
  service: "",
  consent: false,
  date: "",
  time: "",
});
const serviceOptions = [
  { value: "kinesiologia", label: "Kinesiología" },
  { value: "masoterapia", label: "Masoterapia" },
  { value: "rehabilitacion", label: "Rehabilitación" },
];

const primary = ref("#396c91");
const secondary = ref("#a94f39");

function applyPracticeColors(): void {
  document.documentElement.style.setProperty("--ls-primary", primary.value);
  document.documentElement.style.setProperty("--ls-secondary", secondary.value);
}

function resetPracticeColors(): void {
  document.documentElement.style.removeProperty("--ls-primary");
  document.documentElement.style.removeProperty("--ls-secondary");
}

const columns = [
  { key: "patient", label: "Paciente" },
  { key: "time", label: "Hora" },
  { key: "status", label: "Estado" },
];
const rows = [
  { id: "1", patient: "Paciente sintético A", time: "09:00", status: "Confirmada" },
  { id: "2", patient: "Paciente sintético B", time: "10:30", status: "En atención" },
  { id: "3", patient: "Paciente sintético C", time: "12:00", status: "Cancelada" },
];

const tabs: TabItem[] = [
  { id: "summary", label: "Resumen" },
  { id: "notes", label: "Notas" },
  { id: "files", label: "Archivos" },
];
const activeTab = ref("summary");

const modalOpen = ref(false);

const days = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const slots: CalendarSlot[] = [
  { id: "s1", day: "Lun", time: "09:00", state: "free" },
  { id: "s2", day: "Lun", time: "10:00", state: "busy" },
  { id: "s3", day: "Mar", time: "09:00", state: "busy" },
  { id: "s4", day: "Mar", time: "10:00", state: "free" },
  { id: "s5", day: "Mié", time: "09:00", state: "blocked" },
  { id: "s6", day: "Mié", time: "10:00", state: "free" },
];

const plans: PlanSummary[] = [
  { id: "p1", name: "Plan lumbar", sessions: 10, progress: 40 },
  { id: "p2", name: "Rehabilitación hombro", sessions: 8, progress: 75 },
];

const activity: TimelineItem[] = [
  { id: "a1", date: "2026-12-10 09:12", user: "Profesional sintético", action: "Sesión registrada", status: "Completada" },
  { id: "a2", date: "2026-12-10 10:05", user: "Administración sintética", action: "Pago manual registrado", status: "Parcial" },
];
</script>

<template>
  <AppShell>
    <template #brand>
      <div class="flex items-center gap-3">
        <BrandMark />
        <span class="text-xs text-muted">Master kit · catálogo sintético</span>
      </div>
    </template>
    <template #actions>
      <ThemeToggle />
    </template>
    <template #sidebar>
      <nav class="space-y-1 text-sm">
        <a
          v-for="control in controls"
          :key="control.id"
          :href="'#control-' + control.id"
          class="block rounded-md px-2 py-1 text-muted hover:tint-primary hover:text-ink"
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
        <AppCard title="Wordmark LogSalud" caption="Cabin Medium 500, minúsculas, sin icono.">
          <div class="flex flex-wrap items-center gap-6">
            <BrandMark class="text-3xl" />
            <BrandMark />
            <BrandMark class="text-base" />
          </div>
        </AppCard>
      </section>

      <section id="control-layout" data-control="layout" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Layout</h2>
        <AppCard title="Contenedor de aplicación" caption="Cabecera, navegación lateral plegable en móvil, contenido y pie." accent="primary">
          <div class="grid gap-2 sm:grid-cols-[140px_1fr]">
            <div class="rounded-lg border border-line tint-primary p-2 text-xs text-primary">Navegación</div>
            <div class="rounded-lg border border-line bg-canvas p-2 text-xs text-muted">Contenido responsive</div>
          </div>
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
            <AppField id="field-error" label="RUT" model-value="" error="Formato inválido (demostración)" />
            <AppField id="field-disabled" label="Deshabilitado" model-value="" disabled />
          </div>
        </AppCard>
      </section>

      <section id="control-select" data-control="select" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Selección</h2>
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-2">
            <AppSelect id="select-service" v-model="form.service" label="Servicio" :options="serviceOptions" required />
            <AppSelect id="select-empty" label="Sin opciones" :options="[]" help="Estado vacío" />
          </div>
        </AppCard>
      </section>

      <section id="control-choice" data-control="choice" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Elección</h2>
        <AppCard>
          <div class="space-y-3">
            <AppChoice id="choice-consent" v-model="form.consent" label="Consentimiento informado" help="No premarcado." />
            <AppChoice id="choice-reminders" v-model="form.consent" label="Recordatorios por correo" kind="switch" />
            <fieldset class="space-y-2">
              <legend class="text-sm text-ink">Preferencia de contacto</legend>
              <AppChoice id="choice-email" v-model="form.service" kind="radio" name="contact" value="kinesiologia" label="Correo" />
              <AppChoice id="choice-phone" v-model="form.service" kind="radio" name="contact" value="masoterapia" label="Teléfono" />
            </fieldset>
          </div>
        </AppCard>
      </section>

      <section id="control-date_time" data-control="date_time" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Fecha y hora</h2>
        <AppCard>
          <div class="grid gap-4 sm:grid-cols-3">
            <AppDate id="date-main" v-model="form.date" label="Fecha" />
            <AppDate id="time-main" v-model="form.time" type="time" label="Hora" />
            <AppDate id="date-error" model-value="" label="Fecha no disponible" help="Seleccione otro día" />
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
      </section>

      <section id="control-upload" data-control="upload" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Carga de archivos</h2>
        <AppCard>
          <FileField id="upload-logo" label="Logo de la consulta" help="PNG, JPEG o WebP hasta 2 MB (validación pendiente de aceptación)." />
        </AppCard>
      </section>

      <section id="control-color_picker" data-control="color_picker" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Color institucional</h2>
        <AppCard title="Acentos dinámicos" caption="Los colores se aplican como variables CSS sobre ambos temas.">
          <div class="grid gap-4 sm:grid-cols-2">
            <ColorField id="color-primary" v-model="primary" label="Color primario" />
            <ColorField id="color-secondary" v-model="secondary" label="Color secundario" />
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <AppButton size="sm" @click="applyPracticeColors">Aplicar</AppButton>
            <AppButton size="sm" variant="ghost" @click="resetPracticeColors">Restaurar</AppButton>
          </div>
        </AppCard>
      </section>

      <section id="control-table" data-control="table" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Tabla</h2>
        <DataTable :columns="columns" :rows="rows" />
      </section>

      <section id="control-card" data-control="card" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Tarjetas</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <AppCard title="Sesiones" metric="24" accent="primary" caption="Este mes" />
          <AppCard title="Pendientes" metric="3" accent="secondary" />
          <AppCard title="Completadas" metric="21" highlight />
        </div>
      </section>

      <section id="control-status" data-control="status" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Estados</h2>
        <AppCard>
          <div class="flex flex-wrap gap-2">
            <StatusBadge label="Confirmada" tone="success" />
            <StatusBadge label="En atención" tone="info" />
            <StatusBadge label="Cancelada" tone="danger" />
            <StatusBadge label="Pendiente" tone="warning" />
            <StatusBadge label="Inactivo" tone="neutral" />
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
          <AppButton @click="modalOpen = true">Abrir diálogo</AppButton>
        </AppCard>
        <AppModal :open="modalOpen" title="Confirmar cancelación" description="Demostración de diálogo modal con Escape y retorno de foco." @close="modalOpen = false">
          <p class="text-sm text-muted">Esta acción es ilustrativa y no modifica datos.</p>
          <template #actions>
            <AppButton variant="ghost" @click="modalOpen = false">Volver</AppButton>
            <AppButton variant="danger" @click="modalOpen = false">Confirmar</AppButton>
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
        </div>
      </section>

      <section id="control-calendar" data-control="calendar" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Agenda</h2>
        <AppCard>
          <WeekCalendar :days="days" :slots="slots" />
        </AppCard>
      </section>

      <section id="control-plan_cards" data-control="plan_cards" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Planes</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <PlanCard v-for="plan in plans" :key="plan.id" :plan="plan" moveable />
        </div>
      </section>

      <section id="control-media" data-control="media" class="space-y-3">
        <h2 class="text-lg font-semibold text-ink">Adjuntos</h2>
        <AppCard>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MediaThumb name="estudio.png" kind="image" />
            <MediaThumb name="informe.pdf" kind="document" shared />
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
            <AppField id="code-value" label="Código de verificación" placeholder="000000" help="Demostración: código incompleto o inválido." />
          </div>
        </AppCard>
      </section>
    </div>

    <template #footer>
      <span>Servicio implementado por </span><BrandMark class="text-sm" />
    </template>
  </AppShell>
</template>
