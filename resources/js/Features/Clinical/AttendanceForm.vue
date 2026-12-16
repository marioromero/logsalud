<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppDate from "../../Components/AppDate.vue";
import AppField from "../../Components/AppField.vue";
import AppMoneyField from "../../Components/AppMoneyField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import FileField, { type FileSelection } from "../../Components/FileField.vue";
import MediaThumb from "../../Components/MediaThumb.vue";
import { formatClp } from "../../Composables/formatClp";
import { isQaMode } from "../Identity/qa";
import { ownProfile } from "../Agenda/blocks";
import { readCatalogState } from "../Catalog/storage";
import { isEligible, type Treatment } from "../Shared/catalog";
import type { Appointment } from "../Shared/agenda";
import type { MockSession } from "../Shared/identity";
import type { Patient } from "../Shared/patients";
import {
  CLINICAL_LOCATION_LABELS,
  CLINICAL_LOCATIONS,
  CLINICAL_MEDIA_VISIBILITY_LABELS,
  type AttendanceMedia,
  type AttendanceSnapshot,
  type ClinicalLocation,
  type ClinicalMediaVisibility,
} from "../Shared/clinical";
import { createMockClinicalAdapter } from "./adapters";

const props = defineProps<{
  mode: "create" | "correct";
  practiceId: string;
  patientId: string;
  session: MockSession;
  patient: Patient;
  attendanceId?: string;
  initialSnapshot?: AttendanceSnapshot | null;
  initialDraft?: {
    date?: string;
    time?: string;
    location?: ClinicalLocation | "";
    treatmentDescription?: string;
    appointmentId?: string | null;
  };
  linkedAppointmentId?: string | null;
  completedAppointments?: Appointment[];
}>();

const emit = defineEmits<{
  (event: "saved", notice: string): void;
  (event: "cancel"): void;
}>();

const adapter = createMockClinicalAdapter();
const qaMode = isQaMode();
const prefix = computed(() =>
  props.mode === "create" ? "clinical-attendance" : "clinical-correction",
);

const today = new Date().toISOString().slice(0, 10);
const nowTime = new Date().toISOString().slice(11, 16);

const catalog = readCatalogState(props.practiceId);
const currentProfessionalId = ownProfile(props.session) ?? "";
const currentProfessional = catalog.professionals.find(
  (item) => item.id === currentProfessionalId,
);
const currentProfessionalName = currentProfessional?.name ?? "Profesional de la consulta";
const eligibilityProfessionalId = computed(() =>
  props.mode === "correct" && props.initialSnapshot
    ? props.initialSnapshot.professionalId
    : currentProfessionalId,
);
const treatingProfessionalName = computed(() =>
  props.mode === "correct" && props.initialSnapshot
    ? props.initialSnapshot.professionalName
    : currentProfessionalName,
);

const date = ref(props.initialSnapshot?.date ?? props.initialDraft?.date ?? today);
const time = ref(props.initialSnapshot?.time ?? props.initialDraft?.time ?? nowTime);
const location = ref<ClinicalLocation | "">(
  props.initialSnapshot?.location ?? props.initialDraft?.location ?? "",
);
const treatmentDescription = ref(
  props.initialSnapshot?.treatmentDescription ?? props.initialDraft?.treatmentDescription ?? "",
);
const internalNotes = ref(props.initialSnapshot?.internalNotes ?? "");
const patientVisibleNotes = ref(props.initialSnapshot?.patientVisibleNotes ?? "");
const instructions = ref(props.initialSnapshot?.instructions ?? "");
const programReference = ref(props.initialSnapshot?.programReference ?? "");
const correctionReason = ref("");
const appointmentModel = ref(
  props.initialDraft?.appointmentId &&
    props.completedAppointments?.some((item) => item.id === props.initialDraft?.appointmentId)
    ? props.initialDraft.appointmentId
    : "standalone",
);

interface AttendanceItemRow {
  id?: string;
  treatmentId: string;
  treatmentName: string;
  catalogPriceClp: number;
  agreedAmountClp: number;
  historical: boolean;
}

const itemRows = ref<AttendanceItemRow[]>(
  (props.initialSnapshot?.items ?? []).map((item) => ({
    id: item.id,
    treatmentId: item.treatmentId,
    treatmentName: item.treatmentName,
    catalogPriceClp: item.catalogPriceClp,
    agreedAmountClp: item.agreedAmountClp,
    historical: props.mode === "correct",
  })),
);
const selectedTreatmentIds = ref<string[]>(
  itemRows.value.map((row) => row.treatmentId),
);
const amountDrafts = reactive<Record<string, number>>({});
const itemMessages = reactive<Record<string, { tone: "ok" | "error"; text: string }>>({});

for (const row of itemRows.value) {
  amountDrafts[row.treatmentId] = row.agreedAmountClp;
}

const simulateFailure = ref(false);
const simulateDeniedAmount = ref(false);

const mediaList = ref<AttendanceMedia[]>([...(props.initialSnapshot?.media ?? [])]);
const selectedFile = ref<FileSelection | null>(null);
const mediaVisibility = ref<ClinicalMediaVisibility>("private");
const mediaFeedback = ref("");
const mediaError = ref("");
const mediaPreview = ref<{ id: string; url: string | null; text: string } | null>(null);
const mediaPreviewError = ref("");

const submitError = ref("");

const locationOptions = CLINICAL_LOCATIONS.map((value) => ({
  value,
  label: CLINICAL_LOCATION_LABELS[value],
}));

const visibilityOptions = (["private", "shared"] as ClinicalMediaVisibility[]).map((value) => ({
  value,
  label: CLINICAL_MEDIA_VISIBILITY_LABELS[value],
}));

function eligibleTreatments(loc: ClinicalLocation): Treatment[] {
  const professionalId = eligibilityProfessionalId.value;
  return catalog.treatments.filter((treatment) =>
    isEligible(catalog, treatment.id, professionalId, loc),
  );
}

function catalogPriceFor(treatmentId: string, loc: ClinicalLocation | ""): number {
  if (!loc) {
    return 0;
  }
  const treatment = catalog.treatments.find((item) => item.id === treatmentId);
  return treatment ? treatment[loc].priceClp : 0;
}

function syncSelectedFromRows(): void {
  selectedTreatmentIds.value = itemRows.value.map((row) => row.treatmentId);
}

const treatmentOptions = computed<
  { value: string; label: string; note?: string; disabled?: boolean }[]
>(() => {
  const options: {
    value: string;
    label: string;
    note?: string;
    disabled?: boolean;
  }[] = [];
  const listed = new Set<string>();
  for (const row of itemRows.value) {
    listed.add(row.treatmentId);
    options.push({
      value: row.treatmentId,
      label: row.treatmentName,
      note: row.historical
        ? `Histórico · ${formatClp(row.catalogPriceClp)}`
        : formatClp(row.catalogPriceClp),
      disabled: row.historical,
    });
  }
  if (location.value) {
    for (const treatment of eligibleTreatments(location.value)) {
      if (listed.has(treatment.id)) {
        continue;
      }
      options.push({
        value: treatment.id,
        label: treatment.name,
        note: formatClp(treatment[location.value as ClinicalLocation].priceClp),
      });
    }
  }
  return options;
});

const treatmentHelp = computed(() => {
  if (!location.value) {
    return "Seleccione primero la ubicación real de la atención para ver los Tratamientos elegibles.";
  }
  const hasNewOptions = eligibleTreatments(location.value).some(
    (treatment) => !itemRows.value.some((row) => row.treatmentId === treatment.id),
  );
  if (!hasNewOptions) {
    return "No hay Tratamientos nuevos del catálogo actual disponibles para agregar; los ítems históricos se conservan desde el registro.";
  }
  return "Selección predictiva con teclado; puede agregar uno o más Tratamientos individuales. Los ítems históricos se conservan desde el registro y los nuevos usan el catálogo elegible actual.";
});

watch(location, () => {
  if (!location.value) {
    itemRows.value = itemRows.value.filter((row) => row.historical);
    for (const key of Object.keys(amountDrafts)) {
      if (!itemRows.value.some((row) => row.treatmentId === key)) {
        delete amountDrafts[key];
      }
    }
    for (const key of Object.keys(itemMessages)) {
      if (!itemRows.value.some((row) => row.treatmentId === key)) {
        delete itemMessages[key];
      }
    }
    syncSelectedFromRows();
    return;
  }
  const loc = location.value;
  const eligibleIds = new Set(eligibleTreatments(loc).map((item) => item.id));
  const nextRows: AttendanceItemRow[] = [];
  for (const row of itemRows.value) {
    if (row.historical) {
      nextRows.push(row);
      continue;
    }
    if (!eligibleIds.has(row.treatmentId)) {
      delete amountDrafts[row.treatmentId];
      delete itemMessages[row.treatmentId];
      continue;
    }
    const treatment = catalog.treatments.find((item) => item.id === row.treatmentId);
    if (!treatment) {
      delete amountDrafts[row.treatmentId];
      delete itemMessages[row.treatmentId];
      continue;
    }
    const price = treatment[loc].priceClp;
    amountDrafts[row.treatmentId] = price;
    delete itemMessages[row.treatmentId];
    nextRows.push({
      ...row,
      treatmentName: treatment.name,
      catalogPriceClp: price,
      agreedAmountClp: price,
    });
  }
  itemRows.value = nextRows;
  syncSelectedFromRows();
});

function addRowFromCatalog(treatmentId: string): boolean {
  if (!location.value) {
    return false;
  }
  const treatment = eligibleTreatments(location.value).find(
    (item) => item.id === treatmentId,
  );
  if (!treatment) {
    return false;
  }
  const price = treatment[location.value].priceClp;
  itemRows.value = [
    ...itemRows.value,
    {
      treatmentId,
      treatmentName: treatment.name,
      catalogPriceClp: price,
      agreedAmountClp: price,
      historical: false,
    },
  ];
  amountDrafts[treatmentId] = price;
  delete itemMessages[treatmentId];
  return true;
}

watch(
  selectedTreatmentIds,
  (ids) => {
    const selected = new Set(ids);
    const kept = itemRows.value.filter(
      (row) => row.historical || selected.has(row.treatmentId),
    );
    if (kept.length !== itemRows.value.length) {
      for (const row of itemRows.value) {
        if (!kept.some((item) => item.treatmentId === row.treatmentId)) {
          delete amountDrafts[row.treatmentId];
          delete itemMessages[row.treatmentId];
        }
      }
      itemRows.value = kept;
    }
    for (const id of ids) {
      if (itemRows.value.some((row) => row.treatmentId === id)) {
        continue;
      }
      if (!addRowFromCatalog(id)) {
        selectedTreatmentIds.value = selectedTreatmentIds.value.filter(
          (value) => value !== id,
        );
      }
    }
  },
  { deep: true },
);

const items = computed(() =>
  itemRows.value.map((row) => ({
    id: row.id,
    treatmentId: row.treatmentId,
    treatmentName: row.treatmentName,
    catalogPriceClp: row.catalogPriceClp,
    agreedAmountClp: row.agreedAmountClp,
    historical: row.historical,
    catalogEligible: location.value
      ? isEligible(
          catalog,
          row.treatmentId,
          eligibilityProfessionalId.value,
          location.value,
        )
      : false,
  })),
);

const totalClp = computed(() =>
  items.value.reduce(
    (sum, item) =>
      sum + (Number.isSafeInteger(item.agreedAmountClp) ? item.agreedAmountClp : 0),
    0,
  ),
);

const completedAppointmentOptions = computed(() => {
  const list = (props.completedAppointments ?? []).map((appointment) => ({
    value: appointment.id,
    label: `${appointment.date.split("-").reverse().join("/")} ${appointment.start} · ${appointment.treatmentName} · ${CLINICAL_LOCATION_LABELS[appointment.variant]}`,
  }));
  return [{ value: "standalone", label: "Sin cita (atención independiente)" }, ...list];
});

function onAppointmentChange(value: string): void {
  appointmentModel.value = value;
  if (value === "standalone") {
    return;
  }
  const appointment = (props.completedAppointments ?? []).find((item) => item.id === value);
  if (!appointment) {
    return;
  }
  date.value = appointment.date;
  time.value = appointment.start;
  location.value = appointment.variant;
  treatmentDescription.value = appointment.treatmentName;
}

function applyAmount(treatmentId: string): void {
  if (!location.value) {
    itemMessages[treatmentId] = {
      tone: "error",
      text: "Seleccione la ubicación real antes de fijar el monto acordado.",
    };
    return;
  }
  const row = itemRows.value.find((item) => item.treatmentId === treatmentId);
  if (!row) {
    return;
  }
  const requested = Number(amountDrafts[treatmentId] ?? row.agreedAmountClp);
  const result = adapter.checkAgreedAmount(
    props.session,
    props.practiceId,
    props.patientId,
    {
      treatmentId: row.treatmentId,
      location: location.value,
      agreedAmountClp: requested,
      simulateDenied: qaMode && simulateDeniedAmount.value,
      attendanceId: props.mode === "correct" ? props.attendanceId : undefined,
      itemId: row.historical ? row.id : undefined,
    },
  );
  if (result.status === "valid") {
    itemRows.value = itemRows.value.map((item) =>
      item.treatmentId === treatmentId
        ? { ...item, agreedAmountClp: result.data.agreedAmountClp }
        : item,
    );
    amountDrafts[treatmentId] = result.data.agreedAmountClp;
    itemMessages[treatmentId] = { tone: "ok", text: result.data.message };
    return;
  }
  const previous = row.agreedAmountClp;
  amountDrafts[treatmentId] = previous;
  itemMessages[treatmentId] = {
    tone: "error",
    text: `${result.message} Se conserva el monto acordado ${formatClp(previous)}.`,
  };
}

function addPhoto(): void {
  mediaError.value = "";
  mediaFeedback.value = "";
  if (!selectedFile.value) {
    mediaError.value = "Seleccione una fotografía local para agregar como adjunto.";
    return;
  }
  const file = selectedFile.value;
  const result = adapter.addMedia(props.session, props.practiceId, props.patientId, {
    name: file.name,
    kind: "image",
    mime: file.mime,
    sizeBytes: file.sizeBytes,
    visibility: mediaVisibility.value,
    dataUrl: file.dataUrl,
    synthetic: false,
  });
  if (result.status !== "valid") {
    mediaError.value = result.message;
    return;
  }
  mediaList.value = [...mediaList.value, result.data];
  selectedFile.value = null;
  mediaFeedback.value = `Adjunto agregado como ${CLINICAL_MEDIA_VISIBILITY_LABELS[result.data.visibility].toLowerCase()}.`;
}

function addSyntheticDocument(): void {
  mediaError.value = "";
  mediaFeedback.value = "";
  const documentCount = mediaList.value.filter((item) => item.kind === "document").length;
  const result = adapter.addMedia(props.session, props.practiceId, props.patientId, {
    name: `documento-sintetico-${documentCount + 1}.pdf`,
    kind: "document",
    mime: "application/pdf",
    sizeBytes: 2048,
    visibility: mediaVisibility.value,
    dataUrl: null,
    synthetic: true,
  });
  if (result.status !== "valid") {
    mediaError.value = result.message;
    return;
  }
  mediaList.value = [...mediaList.value, result.data];
  mediaFeedback.value = "Documento sintético agregado (metadatos locales, sin archivo real).";
}

function toggleMediaVisibility(media: AttendanceMedia): void {
  const next: ClinicalMediaVisibility = media.visibility === "private" ? "shared" : "private";
  mediaList.value = mediaList.value.map((item) =>
    item.id === media.id ? { ...item, visibility: next } : item,
  );
  mediaFeedback.value = `Visibilidad de ${media.name} actualizada a ${CLINICAL_MEDIA_VISIBILITY_LABELS[next].toLowerCase()}.`;
}

function removeMedia(id: string): void {
  mediaList.value = mediaList.value.filter((item) => item.id !== id);
  if (mediaPreview.value?.id === id) {
    mediaPreview.value = null;
  }
}

function previewMedia(media: AttendanceMedia): void {
  mediaPreviewError.value = "";
  mediaPreview.value = null;
  const result = adapter.previewMedia(
    props.session,
    props.practiceId,
    props.patientId,
    media,
  );
  if (result.status !== "valid") {
    mediaPreviewError.value = result.message;
    return;
  }
  mediaPreview.value = {
    id: result.data.id,
    url: result.data.url,
    text: `${result.data.message} ${result.data.name} · ${CLINICAL_MEDIA_VISIBILITY_LABELS[result.data.visibility]}.`,
  };
}

function submit(): void {
  submitError.value = "";
  if (props.mode === "correct" && correctionReason.value.trim().length < 3) {
    submitError.value = "Indique el motivo de la corrección (mínimo 3 caracteres).";
    return;
  }
  if (!location.value) {
    submitError.value = "Seleccione la ubicación real de la atención: Consulta o Domicilio.";
    return;
  }
  const payload = {
    appointmentId:
      props.mode === "create"
        ? appointmentModel.value === "standalone"
          ? null
          : appointmentModel.value
        : (props.linkedAppointmentId ?? null),
    date: date.value,
    time: time.value,
    location: location.value,
    treatmentDescription: treatmentDescription.value,
    internalNotes: internalNotes.value,
    patientVisibleNotes: patientVisibleNotes.value,
    instructions: instructions.value,
    programReference: programReference.value,
    items: items.value.map((item) => ({
      id: item.id,
      treatmentId: item.treatmentId,
      agreedAmountClp: item.agreedAmountClp,
    })),
    media: mediaList.value,
    simulateFailure: qaMode && simulateFailure.value,
  };
  const result =
    props.mode === "create"
      ? adapter.saveAttendance(props.session, props.practiceId, props.patientId, payload)
      : adapter.correctAttendance(
          props.session,
          props.practiceId,
          props.patientId,
          props.attendanceId ?? "",
          { ...payload, reason: correctionReason.value },
        );
  if (result.status !== "valid") {
    submitError.value = result.message;
    return;
  }
  emit(
    "saved",
    props.mode === "create"
      ? "Atención completada registrada. Cada atención cuenta una vez, sin importar la cantidad de Tratamientos."
      : "Corrección registrada. La atención original y los montos anteriores se conservan en el historial.",
  );
}
</script>

<template>
  <div
    :data-testid="prefix + '-form'"
    class="grid gap-3 rounded-lg border border-line bg-surface p-3"
  >
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p class="text-sm font-semibold text-ink">
          {{ mode === "create" ? "Registrar atención completada" : "Corregir atención con motivo" }}
        </p>
        <p class="mt-0.5 text-xs text-muted">
          Profesional tratante: {{ treatingProfessionalName }} · {{ patient.fullName }}.
          <template v-if="mode === 'correct' && session.displayName !== treatingProfessionalName">
            Corrige: {{ session.displayName }}.
          </template>
          {{
            mode === "create"
              ? "Los datos clínicos son de demostración y viven solo en memoria."
              : "Se conserva el profesional tratante original; la corrección registra un actor, motivo y fecha separados."
          }}
        </p>
      </div>
    </div>

    <AppField
      v-if="mode === 'correct'"
      id="clinical-correction-reason"
      v-model="correctionReason"
      label="Motivo de la corrección"
      required
      help="El motivo queda asociado a la corrección y la versión original se conserva."
    />

    <AppSelect
      v-if="mode === 'create'"
      :id="prefix + '-appointment'"
      :model-value="appointmentModel"
      label="Cita completada vinculada (opcional)"
      :options="completedAppointmentOptions"
      :help="
        completedAppointments && completedAppointments.length
          ? 'Solo se ofrecen citas completadas propias de este paciente. No se modifica el estado de la cita.'
          : 'No hay citas completadas propias para este paciente; se registrará como atención independiente.'
      "
      @update:model-value="onAppointmentChange"
    />

    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <AppDate :id="prefix + '-date'" v-model="date" label="Fecha de atención" required />
      <AppDate :id="prefix + '-time'" v-model="time" label="Hora" type="time" required />
      <AppSelect
        :id="prefix + '-location'"
        v-model="location"
        label="Ubicación real de la atención"
        :options="locationOptions"
        placeholder="Seleccionar ubicación"
        required
        help="Hecho real de la atención: Consulta o Domicilio."
      />
    </div>

    <AppField
      :id="prefix + '-description'"
      v-model="treatmentDescription"
      label="Descripción del Tratamiento o atención realizada"
      required
      help="Texto clínico breve de la atención efectivamente realizada."
    />

    <div class="grid gap-3 sm:grid-cols-2">
      <AppField
        id="clinical-attendance-internal"
        v-model="internalNotes"
        label="Notas clínicas internas"
        multiline
        help="No se muestran en el portal del paciente; no restringen su derecho legal de acceso."
      />
      <AppField
        id="clinical-attendance-visible"
        v-model="patientVisibleNotes"
        label="Observaciones visibles para el paciente"
        multiline
        help="Solo se muestran en el portal futuro si el contenido y los adjuntos se comparten explícitamente."
      />
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <AppField
        id="clinical-attendance-instructions"
        v-model="instructions"
        label="Indicaciones o recomendaciones"
        multiline
      />
      <AppField
        id="clinical-attendance-program"
        v-model="programReference"
        label="Referencia a Programa (solo presentación)"
        help="Referencia futura opcional; la agrupación y el progreso de Programas pertenecen a F-006."
      />
    </div>

    <section class="grid gap-2 rounded-lg border border-line bg-canvas p-3">
      <p class="text-sm font-semibold text-ink">Tratamientos individuales de la atención</p>
      <p class="text-xs text-muted">
        Catálogo y monto acordado se muestran por separado. El monto acordado es un entero en CLP
        sujeto a la respuesta autorizada del adaptador; no se calculan descuentos, impuestos ni
        pagos (D-025 diferido).
      </p>
      <AppAutocomplete
        :id="prefix + '-treatments'"
        v-model="selectedTreatmentIds"
        label="Tratamientos elegibles"
        :options="treatmentOptions"
        :help="treatmentHelp"
        :disabled="!location"
        placeholder="Buscar Tratamiento del catálogo…"
      />
      <div v-if="items.length" class="grid gap-2">
        <div
          v-for="item in items"
          :key="item.treatmentId"
          :data-testid="prefix + '-item-' + item.treatmentId"
          class="grid gap-2 rounded-lg border border-line bg-surface p-2"
        >
          <p
            v-if="item.historical"
            :data-testid="prefix + '-item-historical-' + item.treatmentId"
            class="text-xs text-muted"
          >
            Ítem histórico del snapshot{{ item.catalogEligible ? "" : " · No elegible en el catálogo actual; se conserva el registro original" }}
          </p>
          <div class="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span class="font-medium text-ink">{{ item.treatmentName }}</span>
            <span class="text-muted">
              {{ item.historical ? "Catálogo registrado" : "Catálogo (" + (location ? CLINICAL_LOCATION_LABELS[location] : "—") + ")" }}:
              <span :data-testid="prefix + '-item-catalog-' + item.treatmentId">
                {{ formatClp(item.catalogPriceClp) }}
              </span>
            </span>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <div class="min-w-48 flex-1">
              <AppMoneyField
                :id="prefix + '-item-agreed-' + item.treatmentId"
                v-model="amountDrafts[item.treatmentId]"
                label="Monto acordado autorizado (CLP)"
                :help="'Monto registrado actualmente: ' + formatClp(item.agreedAmountClp)"
              />
            </div>
            <AppButton
              size="sm"
              variant="secondary"
              :data-testid="prefix + '-item-apply-' + item.treatmentId"
              @click="applyAmount(item.treatmentId)"
            >
              Aplicar monto acordado
            </AppButton>
          </div>
          <p
            v-if="itemMessages[item.treatmentId]"
            :data-testid="prefix + '-item-response-' + item.treatmentId"
            class="text-xs"
            :class="
              itemMessages[item.treatmentId]!.tone === 'ok'
                ? 'text-primary'
                : 'text-[var(--color-danger)]'
            "
            :role="itemMessages[item.treatmentId]!.tone === 'ok' ? 'status' : 'alert'"
          >
            {{ itemMessages[item.treatmentId]!.text }}
          </p>
        </div>
      </div>
      <p v-else class="text-xs text-muted">
        Sin Tratamientos individuales agregados.
      </p>
      <p
        v-if="mode === 'create' && !items.length"
        :data-testid="prefix + '-items-required'"
        class="text-xs text-muted"
      >
        Seleccione al menos un Tratamiento individual para guardar una atención nueva. El borrador
        se conserva si el guardado se rechaza.
      </p>
      <p
        :data-testid="prefix + '-total'"
        class="text-sm font-semibold text-ink"
      >
        Total acordado mostrado: {{ formatClp(totalClp) }}
      </p>
    </section>

    <section class="grid gap-2 rounded-lg border border-line bg-canvas p-3">
      <p class="text-sm font-semibold text-ink">Fotos y documentos privados</p>
      <p class="text-xs text-muted">
        Adjuntos sintéticos locales en memoria: no se suben a una red, no se guardan en el
        navegador ni crean URLs privadas reales. La visibilidad predeterminada es privada.
      </p>
      <div class="grid gap-3 sm:grid-cols-2">
        <FileField
          :id="prefix + '-media'"
          label="Seleccionar fotografía local (PNG, JPEG o WebP hasta 2 MB)"
          help="Vista previa local; no se envía ningún archivo."
          :model-value="selectedFile"
          @update:model-value="selectedFile = $event"
        />
        <AppSelect
          :id="prefix + '-media-visibility'"
          v-model="mediaVisibility"
          label="Visibilidad del adjunto"
          :options="visibilityOptions"
          help="Elija explícitamente si se comparte con el paciente; privado es el valor inicial."
        />
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <AppButton
          size="sm"
          variant="secondary"
          :data-testid="prefix + '-media-add'"
          @click="addPhoto"
        >
          Agregar fotografía
        </AppButton>
        <AppButton
          size="sm"
          variant="ghost"
          :data-testid="prefix + '-media-doc'"
          @click="addSyntheticDocument"
        >
          Agregar documento sintético (PDF)
        </AppButton>
      </div>
      <p
        v-if="mediaFeedback"
        :data-testid="prefix + '-media-feedback'"
        class="text-xs text-primary"
        role="status"
      >
        {{ mediaFeedback }}
      </p>
      <p
        v-if="mediaError"
        :data-testid="prefix + '-media-rejection'"
        class="text-xs text-[var(--color-danger)]"
        role="alert"
      >
        {{ mediaError }}
      </p>
      <div v-if="mediaList.length" :data-testid="prefix + '-media-list'" class="grid gap-2 sm:grid-cols-2">
        <div
          v-for="media in mediaList"
          :key="media.id"
          :data-testid="prefix + '-media-item-' + media.id"
          class="grid gap-2 rounded-lg border border-line bg-surface p-2"
        >
          <MediaThumb
            :name="media.name"
            :kind="media.kind"
            :shared="media.visibility === 'shared'"
          />
          <p class="break-all text-xs text-muted">
            Visibilidad explícita: {{ CLINICAL_MEDIA_VISIBILITY_LABELS[media.visibility] }}
          </p>
          <div class="flex flex-wrap gap-2">
            <AppButton
              size="sm"
              variant="secondary"
              :data-testid="prefix + '-media-preview-' + media.id"
              @click="previewMedia(media)"
            >
              Vista previa
            </AppButton>
            <AppButton
              size="sm"
              variant="ghost"
              :data-testid="prefix + '-media-toggle-' + media.id"
              @click="toggleMediaVisibility(media)"
            >
              {{ media.visibility === "private" ? "Compartir explícitamente" : "Volver a privado" }}
            </AppButton>
            <AppButton
              size="sm"
              variant="ghost"
              :data-testid="prefix + '-media-remove-' + media.id"
              @click="removeMedia(media.id)"
            >
              Quitar
            </AppButton>
          </div>
        </div>
      </div>
      <div v-if="mediaPreview" :data-testid="prefix + '-media-preview-result'" class="rounded-lg border border-line bg-surface p-2">
        <p class="text-xs text-primary" role="status">{{ mediaPreview.text }}</p>
        <img
          v-if="mediaPreview.url"
          :src="mediaPreview.url"
          alt="Vista previa sintética del adjunto clínico"
          class="mt-2 max-h-32 rounded border border-line"
        />
      </div>
      <AppAlert
        v-if="mediaPreviewError"
        :data-testid="prefix + '-media-preview-error'"
        title="Vista previa denegada"
        tone="danger"
        role="alert"
      >
        {{ mediaPreviewError }}
      </AppAlert>
    </section>

    <AppChoice
      v-if="qaMode && mode === 'create'"
      :id="prefix + '-simulate-failure'"
      v-model="simulateFailure"
      label="Simular fallo al guardar (solo QA)"
      help="El adaptador rechaza el guardado y el borrador completo se conserva para reintentar."
    />
    <AppChoice
      v-if="qaMode"
      :id="prefix + '-simulate-denied-amount'"
      v-model="simulateDeniedAmount"
      label="Simular rechazo de cambio de monto (solo QA)"
      help="La respuesta denegada conserva el monto acordado anterior y el total no cambia."
    />

    <AppAlert
      v-if="submitError"
      :data-testid="prefix + '-error'"
      title="No se pudo guardar"
      tone="danger"
      role="alert"
    >
      {{ submitError }}
      <span class="mt-1 block">El borrador y el historial previo se conservan.</span>
    </AppAlert>

    <div class="flex flex-wrap gap-2">
      <AppButton size="sm" :data-testid="prefix + '-save'" @click="submit">
        {{ mode === "create" ? "Guardar atención completada" : "Guardar corrección" }}
      </AppButton>
      <AppButton size="sm" variant="ghost" :data-testid="prefix + '-cancel'" @click="emit('cancel')">
        Cancelar
      </AppButton>
    </div>
  </div>
</template>
