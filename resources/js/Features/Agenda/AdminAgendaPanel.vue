<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppInfoHelp from "../../Components/AppInfoHelp.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import FormSection from "../../Components/FormSection.vue";
import { formatClp, parseClp } from "../../Composables/formatClp";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import type { MockSession } from "../Shared/identity";
import type { AgendaSettings } from "../Shared/agenda";
import { dateKey } from "../../Data/agenda";
import {
  agendaAccess,
  initialBookingStaffingIssue,
  team,
  type Permission,
  type Policy,
} from "./blocks";
import { bookingLimit, type LeadTime } from "./booking";
import LeadTimeFields from "./LeadTimeFields.vue";
import WeeklyHoursEditor from "./WeeklyHoursEditor.vue";
import { inheritsWeek, practiceWeek, readWeek, weekSummary } from "./weekly";

const props = defineProps<{ practiceId: string; session: MockSession }>();

const access = agendaAccess(props.session, props.practiceId);
const roster = team(props.practiceId);
const today = dateKey(new Date());
const { toast, ack, showAck, dismissToast, acknowledge } = useOperationFeedback();

type EditorName =
  | "general-hours"
  | "general-lead"
  | "general-booking"
  | "general-policy"
  | "person-hours"
  | "person-lead"
  | "person-permission";

const target = ref("");
const options = roster.map((person) => ({
  value: person.id,
  label: person.name,
  note: person.active ? "" : "Inactivo",
}));
const chosen = computed({
  get: () => (target.value ? [target.value] : []),
  set: (ids: string[]) => {
    const next = ids[0] ?? "";
    guard(() => select(next));
  },
});
const person = computed(() => roster.find((item) => item.id === target.value));

const openEditor = ref<EditorName | null>(null);
const pendingAction = ref<null | (() => void)>(null);
const personRestore = ref(false);
const personRestoreAttempt = ref(0);
const generalHoursDirty = ref(false);
const personHoursDirty = ref(false);
const generalHoursAckOpen = ref(false);
const personHoursAckOpen = ref(false);

const savedBookingSettings = computed(() => access.settings());
const generalBookingSummary = computed(() => {
  const settings = savedBookingSettings.value;
  const modeLabel = settings.bookingMode === "initial" ? "Fecha y hora" : "Por tratamiento";
  const priceLabel = settings.showPublicPrices
    ? "Precios públicos visibles"
    : "Precios públicos ocultos";
  return `${modeLabel} · ${priceLabel} · Inicio cada ${settings.startIntervalMinutes} min · Cambios hasta ${settings.cutoffHours} h antes`;
});
const generalCutoff = ref(savedBookingSettings.value.cutoffHours);
const generalInterval = ref(savedBookingSettings.value.startIntervalMinutes);
const generalBookingMode = ref(savedBookingSettings.value.bookingMode);
const generalShowPublicPrices = ref(savedBookingSettings.value.showPublicPrices);
const generalInitialDuration = ref<number | string>(
  savedBookingSettings.value.initialDurationMinutes,
);
const generalInitialClinic = ref(savedBookingSettings.value.initialClinicEnabled);
const generalInitialHome = ref(savedBookingSettings.value.initialHomeEnabled);
const generalInitialHomeFee = ref(
  savedBookingSettings.value.initialHomeSurchargeClp === null
    ? ""
    : formatClp(savedBookingSettings.value.initialHomeSurchargeClp),
);
const generalInitialBasePrice = ref(
  savedBookingSettings.value.initialBasePriceClp === null
    ? ""
    : formatClp(savedBookingSettings.value.initialBasePriceClp),
);
const generalBookingError = ref("");
const generalModeError = ref("");
const generalDurationError = ref("");
const generalModalitiesError = ref("");
const generalHomeFeeError = ref("");
const generalBasePriceError = ref("");
const generalModeIssue = computed(() =>
  generalBookingMode.value === "initial"
    ? initialBookingStaffingIssue(props.practiceId)
    : "",
);
const generalVisibilityHelp = computed(() =>
  !generalShowPublicPrices.value &&
  (generalBookingMode.value === "catalog" || generalInitialHome.value)
    ? "El recargo a domicilio se informa siempre."
    : "",
);

function parseOptionalMoneyInput(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = parseClp(trimmed);
  return parsed === null ? "invalid" : parsed;
}

function moneyDraftMatches(raw: string, saved: number | null): boolean {
  const parsed = parseOptionalMoneyInput(raw);
  return parsed !== "invalid" && parsed === saved;
}

const generalBookingDirty = computed(() => {
  const saved = savedBookingSettings.value;
  return (
    generalCutoff.value !== saved.cutoffHours ||
    generalInterval.value !== saved.startIntervalMinutes ||
    generalBookingMode.value !== saved.bookingMode ||
    generalShowPublicPrices.value !== saved.showPublicPrices ||
    Number(generalInitialDuration.value) !== saved.initialDurationMinutes ||
    String(generalInitialDuration.value).trim() !== String(saved.initialDurationMinutes) ||
    generalInitialClinic.value !== saved.initialClinicEnabled ||
    generalInitialHome.value !== saved.initialHomeEnabled ||
    !moneyDraftMatches(generalInitialHomeFee.value, saved.initialHomeSurchargeClp) ||
    !moneyDraftMatches(generalInitialBasePrice.value, saved.initialBasePriceClp)
  );
});

const generalWeek = computed(() => practiceWeek(props.practiceId));
const generalHours = computed(() => weekSummary(generalWeek.value));
const generalRule = computed(() => access.generalRule());
const generalLimit = computed(() => bookingLimit(today, generalRule.value));
const generalPolicy = ref<Policy>(access.policy());
const generalPolicyView = computed(() => access.policy());
const generalPolicyDirty = computed(() => {
  const saved = generalPolicyView.value;
  return (
    generalPolicy.value.mode !== saved.mode ||
    generalPolicy.value.ids.join("|") !== saved.ids.join("|")
  );
});

const generalLead = ref<LeadTime>({ ...generalRule.value });
const generalLeadError = ref("");
const generalLeadDirty = computed(() => !sameRule(generalLead.value, generalRule.value));

const personWeek = computed(() =>
  target.value ? readWeek(props.practiceId, target.value) : [],
);
const personHours = computed(() => (target.value ? weekSummary(personWeek.value) : ""));
const personInherits = computed(() =>
  target.value ? inheritsWeek(props.practiceId, target.value) : true,
);
const personRules = computed(() =>
  target.value ? access.bookingRules(target.value) : null,
);
const personLimit = computed(() =>
  personRules.value ? bookingLimit(today, personRules.value.individual ?? personRules.value.general) : "",
);
const personPermission = computed<Permission | "inherit">(() =>
  target.value ? access.permission(target.value) : "inherit",
);
const personPermissionDraft = ref<Permission | "inherit">("inherit");
const personPermissionDirty = computed(() => personPermissionDraft.value !== personPermission.value);

const personLead = ref<LeadTime | null>(null);
const personLeadError = ref("");
const personLeadDirty = computed(() => {
  const saved = personRules.value?.individual ?? null;
  const draft = personLead.value;
  if (!saved && !draft) return false;
  if (!saved || !draft) return true;
  return !sameRule(saved, draft);
});

const anyDirty = computed(
  () =>
    (openEditor.value === "general-hours" && generalHoursDirty.value) ||
    (openEditor.value === "person-hours" && personHoursDirty.value) ||
    (openEditor.value === "general-lead" && generalLeadDirty.value) ||
    (openEditor.value === "general-booking" && generalBookingDirty.value) ||
    (openEditor.value === "general-policy" && generalPolicyDirty.value) ||
    (openEditor.value === "person-lead" && personLeadDirty.value) ||
    (openEditor.value === "person-permission" && personPermissionDirty.value),
);

const generalPolicyError = ref("");

watch(anyDirty, (dirty) => {
  if (!dirty) pendingAction.value = null;
});

watch(openEditor, (name) => {
  if (name !== "general-hours") {
    generalHoursDirty.value = false;
    generalHoursAckOpen.value = false;
  }
  if (name !== "person-hours") {
    personHoursDirty.value = false;
    personHoursAckOpen.value = false;
  }
});

watch(target, () => {
  openEditor.value = null;
  personRestore.value = false;
  generalHoursDirty.value = false;
  personHoursDirty.value = false;
  generalHoursAckOpen.value = false;
  personHoursAckOpen.value = false;
  resetPersonLead();
  resetPersonPermission();
});

function sameRule(a: LeadTime, b: LeadTime): boolean {
  return a.amount === b.amount && a.unit === b.unit;
}

function guard(action: () => void): void {
  if (anyDirty.value) {
    pendingAction.value = action;
    return;
  }
  action();
}

function keepEditing(): void {
  pendingAction.value = null;
}

function discardPending(): void {
  const action = pendingAction.value;
  pendingAction.value = null;
  action?.();
}

function select(id: string): void {
  target.value = id;
}

function toggleEditor(name: EditorName, before?: () => void): void {
  if (openEditor.value === name) {
    guard(() => {
      openEditor.value = null;
    });
    return;
  }
  guard(() => {
    before?.();
    openEditor.value = name;
  });
}

function resetGeneralLead(): void {
  generalLead.value = { ...generalRule.value };
  generalLeadError.value = "";
}

function toggleGeneralLead(): void {
  toggleEditor("general-lead", resetGeneralLead);
}

function resetGeneralPolicy(): void {
  generalPolicy.value = access.policy();
  generalPolicyError.value = "";
}

function toggleGeneralPolicy(): void {
  toggleEditor("general-policy", resetGeneralPolicy);
}

function resetGeneralBooking(): void {
  const settings = access.settings();
  generalCutoff.value = settings.cutoffHours;
  generalInterval.value = settings.startIntervalMinutes;
  generalBookingMode.value = settings.bookingMode;
  generalShowPublicPrices.value = settings.showPublicPrices;
  generalInitialDuration.value = settings.initialDurationMinutes;
  generalInitialClinic.value = settings.initialClinicEnabled;
  generalInitialHome.value = settings.initialHomeEnabled;
  generalInitialHomeFee.value =
    settings.initialHomeSurchargeClp === null
      ? ""
      : formatClp(settings.initialHomeSurchargeClp);
  generalInitialBasePrice.value =
    settings.initialBasePriceClp === null ? "" : formatClp(settings.initialBasePriceClp);
  generalBookingError.value = "";
  generalModeError.value = "";
  generalDurationError.value = "";
  generalModalitiesError.value = "";
  generalHomeFeeError.value = "";
  generalBasePriceError.value = "";
}

function toggleGeneralBooking(): void {
  toggleEditor("general-booking", resetGeneralBooking);
}

function saveGeneralBooking(): void {
  generalBookingError.value = "";
  generalModeError.value = "";
  generalDurationError.value = "";
  generalModalitiesError.value = "";
  generalHomeFeeError.value = "";
  generalBasePriceError.value = "";
  const parsedHome = generalInitialHome.value
    ? parseOptionalMoneyInput(generalInitialHomeFee.value)
    : null;
  const parsedBase = parseOptionalMoneyInput(generalInitialBasePrice.value);
  if (parsedHome === "invalid") {
    generalHomeFeeError.value = "Ingrese un monto en CLP válido (entero mayor o igual a 0).";
    return;
  }
  if (parsedBase === "invalid") {
    generalBasePriceError.value = "Ingrese un monto en CLP válido (entero mayor o igual a 0).";
    return;
  }
  const next: AgendaSettings = {
    cutoffHours: Number(generalCutoff.value),
    startIntervalMinutes: Number(generalInterval.value),
    requireInProgress: false,
    bookingMode: generalBookingMode.value,
    showPublicPrices: Boolean(generalShowPublicPrices.value),
    initialDurationMinutes: Number(generalInitialDuration.value),
    initialClinicEnabled: Boolean(generalInitialClinic.value),
    initialHomeEnabled: Boolean(generalInitialHome.value),
    initialHomeSurchargeClp: parsedHome,
    initialBasePriceClp: parsedBase,
  };
  const result = access.saveSettings(next);
  if (!result.ok) {
    const message = result.message ?? "Revisa los valores de la configuración.";
    if (result.field === "bookingMode") generalModeError.value = message;
    else if (result.field === "initialDurationMinutes") generalDurationError.value = message;
    else if (result.field === "initialModalities") generalModalitiesError.value = message;
    else if (result.field === "initialHomeSurchargeClp") generalHomeFeeError.value = message;
    else if (result.field === "initialBasePriceClp") generalBasePriceError.value = message;
    else generalBookingError.value = message;
    return;
  }
  resetGeneralBooking();
  openEditor.value = null;
  showAck({ title: "Configuración guardada", message: "Configuración de reservas actualizada." });
}

function resetPersonLead(): void {
  const rule = personRules.value?.individual;
  personLead.value = rule ? { ...rule } : null;
  personLeadError.value = "";
}

function togglePersonLead(): void {
  toggleEditor("person-lead", resetPersonLead);
}

function applyPersonRestore(): void {
  personRestore.value = true;
  personRestoreAttempt.value += 1;
}

function restorePersonHours(): void {
  if (openEditor.value === "person-hours") {
    guard(applyPersonRestore);
    return;
  }
  guard(() => {
    applyPersonRestore();
    openEditor.value = "person-hours";
  });
}

function guardAndClose(reset?: () => void): void {
  guard(() => {
    reset?.();
    openEditor.value = null;
  });
}

function cancelGeneralHours(): void {
  if (generalHoursAckOpen.value) {
    return;
  }
  guardAndClose();
}

function cancelGeneralLead(): void {
  guardAndClose(resetGeneralLead);
}

function cancelGeneralBooking(): void {
  guardAndClose(resetGeneralBooking);
}

function cancelGeneralPolicy(): void {
  guardAndClose(resetGeneralPolicy);
}

function cancelPersonLead(): void {
  guardAndClose(resetPersonLead);
}

function cancelPersonHours(): void {
  if (personHoursAckOpen.value) {
    return;
  }
  guardAndClose(() => {
    personRestore.value = false;
  });
}

function saveGeneralLead(): void {
  if (!access.saveGeneralRules(generalLead.value, today)) {
    generalLeadError.value = "Ingresa un plazo entero positivo.";
    return;
  }
  resetGeneralLead();
  openEditor.value = null;
  showAck({ title: "Anticipación actualizada", message: "Anticipación general actualizada." });
}

function savePersonLead(): void {
  if (!target.value) return;
  const rule = personLead.value;
  if (rule && !bookingLimit(today, rule)) {
    personLeadError.value = "Ingresa un plazo entero positivo.";
    return;
  }
  if (!access.saveIndividualRules(target.value, rule, today)) {
    personLeadError.value = "No fue posible guardar la anticipación.";
    return;
  }
  resetPersonLead();
  openEditor.value = null;
  showAck({
    title: "Anticipación actualizada",
    message: rule
      ? "Anticipación personalizada actualizada."
      : "Se usa la anticipación general.",
  });
}

function restorePersonLead(): void {
  if (!target.value) return;
  guard(() => {
    access.saveIndividualRules(target.value, null, today);
    resetPersonLead();
    openEditor.value = null;
    showAck({ title: "Anticipación actualizada", message: "Se usa la anticipación general." });
  });
}

function saveGeneralPolicy(): void {
  if (generalPolicy.value.mode === "some" && !generalPolicy.value.ids.length) {
    generalPolicyError.value = "Selecciona al menos un profesional.";
    return;
  }
  access.update(generalPolicy.value);
  resetGeneralPolicy();
  openEditor.value = null;
  showAck({ title: "Permisos actualizados", message: "Permisos generales actualizados." });
}

function resetPersonPermission(): void {
  personPermissionDraft.value = personPermission.value;
}

function togglePersonPermission(): void {
  toggleEditor("person-permission", resetPersonPermission);
}

function savePersonPermission(): void {
  if (!target.value) return;
  access.setPermission(target.value, personPermissionDraft.value);
  resetPersonPermission();
  openEditor.value = null;
  showAck({
    title: "Permisos actualizados",
    message:
      personPermissionDraft.value === "inherit"
        ? "Se usa la configuración general."
        : personPermissionDraft.value === "allow"
          ? "Bloqueos propios permitidos."
          : "Bloqueos propios no permitidos.",
  });
}

function cancelPersonPermission(): void {
  guardAndClose(resetPersonPermission);
}

function policySummary(policy: Policy): string {
  if (policy.mode === "all") return "Todos los profesionales";
  if (policy.mode === "none") return "Nadie";
  const names = policy.ids
    .map((id) => roster.find((item) => item.id === id)?.name)
    .filter((name): name is string => !!name);
  return names.length ? names.join(", ") : "Solo los seleccionados";
}

function limitText(limit: string): string {
  return limit ? `Reservas hasta el ${limit.split("-").reverse().join("/")}` : "Sin plazo configurado";
}

const personPermissionText = computed(() => {
  if (personPermission.value === "allow") return "Permitir bloqueos propios";
  if (personPermission.value === "deny") return "No permitir bloqueos propios";
  return "Usar configuración general";
});

const personPermissionOrigin = computed(() =>
  personPermission.value === "inherit" ? "General" : "Personalizado",
);

const generalPolicySummary = computed(() => policySummary(generalPolicyView.value));

const helpCopy = {
  generalHours:
    "Define los días y las horas de atención de la consulta. Es el horario que se usa si una profesional no tiene uno propio.",
  weeklyEditor:
    "Indica cuándo se atiende cada día. Puedes añadir tramos si hay una pausa y cerrar un día si no atiendes.",
  lead:
    "Define hasta qué fecha futura se pueden pedir horas. Por ejemplo, 60 días permite reservar hasta 60 días hacia adelante.",
  onlineBooking:
    "Define cómo se ofrecen las horas y qué información ve el paciente al reservar.",
  generalBlocking:
    "Define quién puede apartar períodos de la agenda para que no estén disponibles para nuevas reservas.",
  enabledProfessionals:
    "Elige quiénes podrán bloquear períodos de su agenda cuando solo algunos tienen permiso.",
  professional:
    "Elige de quién quieres consultar o cambiar los ajustes personalizados.",
  personHours:
    "Permite definir un horario distinto para esta profesional. Si usa General, sigue el horario de la consulta.",
  personLead:
    "Activa un plazo diferente al general para esta profesional. Si no lo activas, se usa el de la consulta.",
  personPermissions:
    "Elige si esta profesional puede bloquear horas o si debe seguir la regla general.",
  bookingMode:
    "Con una sola profesional, Fecha y hora permite elegir directamente una hora disponible. Por tratamiento, el paciente elige el tratamiento antes de ver los horarios.",
  defaultDuration:
    "Tiempo reservado para cada consulta inicial. Si eliges 60 minutos, se ocupa una hora de agenda.",
  modalities:
    "Indica si atiendes en la consulta, a domicilio del paciente o en ambos lugares.",
  homeSurcharge:
    "Monto adicional por la atención a domicilio, aparte del precio de la consulta.",
  basePrice:
    "Monto base de una consulta inicial. Dejarlo vacío significa que no has definido un precio base, no que la atención sea gratis.",
  publicPrices:
    "Permite que el paciente vea los precios configurados al reservar. Si lo desactivas, no verá el precio base; el recargo a domicilio se informa cuando corresponda.",
  cutoff:
    "Define cuántas horas antes de una cita puede el paciente cambiarla o cancelarla. Con 3 horas, una cita a las 15:00 puede cambiarse hasta las 12:00.",
  interval:
    "Separación entre las horas ofrecidas para empezar. Con 15 minutos podrían ofrecerse 09:00, 09:15 y 09:30. No cambia cuánto dura la atención.",
} as const;
</script>

<template>
  <div data-testid="admin-agenda-panel" class="space-y-4">
    <FormSection legend="Ajustes generales">
      <div class="divide-y divide-line">
        <section data-testid="general-hours-row" class="py-2 first:pt-0">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
                <span class="min-w-0">Horario semanal</span>
                <AppInfoHelp label="Horario semanal" :text="helpCopy.generalHours" />
              </p>
              <p class="text-xs text-muted" data-testid="general-hours-summary">{{ generalHours }}</p>
            </div>
            <div class="flex items-center gap-2">
              <AppButton
                size="sm"
                variant="secondary"
                data-testid="general-hours-edit"
                @click="toggleEditor('general-hours')"
              >
                Editar
              </AppButton>
            </div>
          </div>
        </section>

        <section data-testid="general-lead-row" class="py-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
                <span class="min-w-0">Anticipación de reservas</span>
                <AppInfoHelp label="Anticipación de reservas" :text="helpCopy.lead" />
              </p>
              <p class="text-xs text-muted" data-testid="general-lead-summary">{{ limitText(generalLimit) }}</p>
            </div>
            <div class="flex items-center gap-2">
              <AppButton
                size="sm"
                variant="secondary"
                data-testid="general-lead-edit"
                @click="toggleGeneralLead"
              >
                Editar
              </AppButton>
            </div>
          </div>
        </section>

        <section data-testid="general-booking-row" class="py-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
                <span class="min-w-0">Reservas en línea y gestión de citas</span>
                <AppInfoHelp
                  label="Reservas en línea y gestión de citas"
                  :text="helpCopy.onlineBooking"
                />
              </p>
              <p class="text-xs text-muted" data-testid="general-booking-summary">{{ generalBookingSummary }}</p>
            </div>
            <div class="flex items-center gap-2">
              <AppButton
                size="sm"
                variant="secondary"
                data-testid="general-booking-edit"
                @click="toggleGeneralBooking"
              >
                Editar
              </AppButton>
            </div>
          </div>
        </section>

        <section data-testid="general-permissions-row" class="py-2 last:pb-0">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
                <span class="min-w-0">Permisos de bloqueo</span>
                <AppInfoHelp label="Permisos de bloqueo" :text="helpCopy.generalBlocking" />
              </p>
              <p class="text-xs text-muted" data-testid="general-permissions-summary">{{ generalPolicySummary }}</p>
            </div>
            <div class="flex items-center gap-2">
              <AppButton
                size="sm"
                variant="secondary"
                data-testid="general-permissions-edit"
                @click="toggleGeneralPolicy"
              >
                Editar
              </AppButton>
            </div>
          </div>
        </section>
      </div>
    </FormSection>

    <FormSection legend="Ajustes personalizados">
      <div v-if="roster.length">
        <div class="flex items-center gap-1.5">
          <label for="agenda-professional-input" class="block text-sm font-medium text-ink">
            Profesional
          </label>
          <AppInfoHelp label="Profesional" :text="helpCopy.professional" />
        </div>
        <AppAutocomplete
          id="agenda-professional"
          v-model="chosen"
          label=""
          :options="options"
          :multiple="false"
          placeholder="Buscar profesional"
        />
      </div>
      <p v-else class="text-sm text-muted">Sin profesionales disponibles en esta consulta.</p>

      <template v-if="target && person">
        <p class="text-sm font-medium text-ink" data-testid="admin-agenda-target">
          {{ person.name }}
        </p>

        <div class="divide-y divide-line">
          <section data-testid="person-hours-row" class="py-2 first:pt-0">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <span class="min-w-0">Horario semanal</span>
                  <AppInfoHelp label="Horario semanal propio" :text="helpCopy.personHours" />
                </p>
                <p class="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span data-testid="person-hours-summary">{{ personHours }}</span>
                  <span
                    data-testid="person-hours-origin"
                    class="rounded-full bg-canvas px-2 py-0.5 text-[11px]"
                  >
                    {{ personInherits ? "General" : "Personalizado" }}
                  </span>
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <AppButton
                  v-if="!personInherits"
                  size="sm"
                  variant="ghost"
                  data-testid="person-hours-restore"
                  @click="restorePersonHours"
                >
                  Restaurar
                </AppButton>
                <AppButton
                  size="sm"
                  variant="secondary"
                  data-testid="person-hours-edit"
                  @click="toggleEditor('person-hours', () => { personRestore = false; })"
                >
                  Editar
                </AppButton>
              </div>
            </div>
          </section>

          <section data-testid="person-lead-row" class="py-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <span class="min-w-0">Anticipación de reservas</span>
                  <AppInfoHelp label="Anticipación de reservas propia" :text="helpCopy.personLead" />
                </p>
                <p class="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span data-testid="person-lead-summary">{{ limitText(personLimit) }}</span>
                  <span
                    data-testid="person-lead-origin"
                    class="rounded-full bg-canvas px-2 py-0.5 text-[11px]"
                  >
                    {{ personRules?.individual ? "Personalizado" : "General" }}
                  </span>
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <AppButton
                  v-if="personRules?.individual"
                  size="sm"
                  variant="ghost"
                  data-testid="person-lead-restore"
                  @click="restorePersonLead"
                >
                  Restaurar
                </AppButton>
                <AppButton
                  size="sm"
                  variant="secondary"
                  data-testid="person-lead-edit"
                  @click="togglePersonLead"
                >
                  Editar
                </AppButton>
              </div>
            </div>
          </section>

          <section data-testid="person-permissions-row" class="py-2 last:pb-0">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <span class="min-w-0">Permisos de bloqueo</span>
                  <AppInfoHelp label="Permisos de bloqueo propios" :text="helpCopy.personPermissions" />
                </p>
                <p class="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span data-testid="person-permissions-summary">{{ personPermissionText }}</span>
                  <span
                    data-testid="person-permissions-origin"
                    class="rounded-full bg-canvas px-2 py-0.5 text-[11px]"
                  >
                    {{ personPermissionOrigin }}
                  </span>
                </p>
              </div>
              <AppButton
                size="sm"
                variant="secondary"
                data-testid="person-permissions-edit"
                @click="togglePersonPermission"
              >
                Editar
              </AppButton>
            </div>
          </section>
        </div>
      </template>
    </FormSection>

    <AppModal
      :open="openEditor === 'general-hours'"
      title="Horario semanal"
      @close="cancelGeneralHours"
    >
      <div v-if="openEditor === 'general-hours'" data-testid="general-hours-editor" class="modal-body">
        <div class="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink">
          <span>Días y tramos</span>
          <AppInfoHelp label="Días y tramos" :text="helpCopy.weeklyEditor" />
        </div>
        <WeeklyHoursEditor
          :practice-id="practiceId"
          :professional-id="''"
          :professional-name="''"
          scope="practice"
          admin
          @dirty="generalHoursDirty = $event"
          @ack-open="generalHoursAckOpen = $event"
        />
      </div>
      <template #actions>
        <AppButton
          v-if="!generalHoursAckOpen"
          variant="ghost"
          data-testid="general-hours-cancel"
          @click="cancelGeneralHours"
        >
          Cancelar
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="openEditor === 'person-hours' && !!person"
      title="Horario semanal"
      :description="person?.name"
      @close="cancelPersonHours"
    >
      <div
        v-if="openEditor === 'person-hours' && person"
        :key="person.id + (personRestore ? '-restore-' + personRestoreAttempt : '-edit')"
        data-testid="person-hours-editor"
        class="modal-body"
      >
        <div class="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink">
          <span>Días y tramos</span>
          <AppInfoHelp label="Días y tramos" :text="helpCopy.weeklyEditor" />
        </div>
        <WeeklyHoursEditor
          :practice-id="practiceId"
          :professional-id="person.id"
          :professional-name="person.name"
          :start-in-restore="personRestore"
          guard-restore
          admin
          @request-restore="restorePersonHours"
          @dirty="personHoursDirty = $event"
          @ack-open="personHoursAckOpen = $event"
        />
      </div>
      <template #actions>
        <AppButton
          v-if="!personHoursAckOpen"
          variant="ghost"
          data-testid="person-hours-cancel"
          @click="cancelPersonHours"
        >
          Cancelar
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="openEditor === 'general-lead'"
      title="Anticipación de reservas"
      @close="cancelGeneralLead"
    >
      <div v-if="openEditor === 'general-lead'" data-testid="general-lead-editor" class="grid gap-2 text-sm">
        <LeadTimeFields v-model="generalLead" label="Plazo general" :help="helpCopy.lead" />
        <p v-if="generalLeadError" role="alert" class="text-xs text-[var(--color-danger)]">
          {{ generalLeadError }}
        </p>
      </div>
      <template #actions>
        <AppButton size="sm" variant="ghost" data-testid="general-lead-cancel" @click="cancelGeneralLead">
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="general-lead-save" @click="saveGeneralLead">
          Guardar
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="openEditor === 'general-booking'"
      title="Reservas en línea"
      bounded
      @close="cancelGeneralBooking"
    >
      <div
        v-if="openEditor === 'general-booking'"
        data-testid="general-booking-editor"
        class="grid gap-3 text-sm"
      >
        <fieldset class="grid gap-2">
          <legend class="text-sm font-medium text-ink">
            <span class="inline-flex items-center gap-1.5">
              Forma de reserva
              <AppInfoHelp label="Forma de reserva" :text="helpCopy.bookingMode" />
            </span>
          </legend>
          <div class="grid gap-2 sm:grid-cols-2">
            <AppChoice
              id="general-booking-mode-initial"
              kind="radio"
              variant="segmented"
              name="general-booking-mode"
              value="initial"
              :model-value="generalBookingMode"
              label="Fecha y hora"
              @update:model-value="generalBookingMode = 'initial'"
            />
            <AppChoice
              id="general-booking-mode-catalog"
              kind="radio"
              variant="segmented"
              name="general-booking-mode"
              value="catalog"
              :model-value="generalBookingMode"
              label="Por tratamiento"
              @update:model-value="generalBookingMode = 'catalog'"
            />
          </div>
          <p
            v-if="generalModeError || generalModeIssue"
            data-testid="general-booking-mode-error"
            role="alert"
            class="text-xs text-[var(--color-danger)]"
          >
            {{ generalModeError || generalModeIssue }}
          </p>
        </fieldset>

        <div
          v-if="generalBookingMode === 'initial'"
          data-testid="general-initial-settings"
          class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
        >
          <div class="grid gap-1">
            <div class="flex items-center gap-1.5">
              <label for="general-initial-duration" class="block">
                Duración predeterminada (min)
              </label>
              <AppInfoHelp
                label="Duración predeterminada (min)"
                :text="helpCopy.defaultDuration"
              />
            </div>
            <input
              id="general-initial-duration"
              v-model.number="generalInitialDuration"
              data-testid="general-initial-duration"
              type="number"
              min="1"
              step="1"
              class="field"
            />
          </div>
          <p
            v-if="generalDurationError"
            data-testid="general-initial-duration-error"
            role="alert"
            class="text-xs text-[var(--color-danger)]"
          >
            {{ generalDurationError }}
          </p>

          <fieldset class="grid gap-2">
            <legend class="text-sm font-medium text-ink">
              <span class="inline-flex items-center gap-1.5">
                Modalidades
                <AppInfoHelp label="Modalidades" :text="helpCopy.modalities" />
              </span>
            </legend>
            <div class="flex flex-wrap gap-4">
              <AppChoice
                id="general-initial-clinic"
                v-model="generalInitialClinic"
                kind="checkbox"
                label="Consulta"
              />
              <AppChoice
                id="general-initial-home"
                v-model="generalInitialHome"
                kind="checkbox"
                label="Domicilio"
              />
            </div>
            <p
              v-if="generalModalitiesError"
              data-testid="general-initial-modalities-error"
              role="alert"
              class="text-xs text-[var(--color-danger)]"
            >
              {{ generalModalitiesError }}
            </p>
          </fieldset>

          <div v-if="generalInitialHome" class="grid gap-1">
            <div class="flex items-center gap-1.5">
              <label for="general-initial-home-fee" class="block text-sm font-medium text-ink">
                Recargo a domicilio
              </label>
              <AppInfoHelp label="Recargo a domicilio" :text="helpCopy.homeSurcharge" />
            </div>
            <input
              id="general-initial-home-fee"
              v-model="generalInitialHomeFee"
              data-testid="general-initial-home-fee"
              type="text"
              inputmode="numeric"
              class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              :aria-invalid="generalHomeFeeError ? 'true' : undefined"
            />
            <p
              v-if="generalHomeFeeError"
              data-testid="general-initial-home-fee-error"
              role="alert"
              class="text-xs text-[var(--color-danger)]"
            >
              {{ generalHomeFeeError }}
            </p>
          </div>

          <div class="grid gap-1">
            <div class="flex items-center gap-1.5">
              <label
                for="general-initial-base-price"
                class="block text-sm font-medium text-ink"
              >
                Precio de la consulta (opcional)
              </label>
              <AppInfoHelp
                label="Precio de la consulta (opcional)"
                :text="helpCopy.basePrice"
              />
            </div>
            <input
              id="general-initial-base-price"
              v-model="generalInitialBasePrice"
              data-testid="general-initial-base-price"
              type="text"
              inputmode="numeric"
              class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              :aria-invalid="generalBasePriceError ? 'true' : undefined"
            />
            <p
              v-if="generalBasePriceError"
              data-testid="general-initial-base-price-error"
              role="alert"
              class="text-xs text-[var(--color-danger)]"
            >
              {{ generalBasePriceError }}
            </p>
          </div>
        </div>

        <div class="flex items-start gap-1.5">
          <AppChoice
            class="min-w-0 flex-1"
            id="general-show-public-prices"
            v-model="generalShowPublicPrices"
            kind="switch"
            label="Mostrar precios en reservas públicas"
            :help="generalVisibilityHelp"
          />
          <AppInfoHelp
            label="Mostrar precios en reservas públicas"
            :text="helpCopy.publicPrices"
          />
        </div>

        <div class="grid gap-1">
          <div class="flex items-center gap-1.5">
            <label for="general-cutoff-input" class="block">
              Antelación mínima para cancelar o reprogramar (horas)
            </label>
            <AppInfoHelp
              label="Antelación mínima para cancelar o reprogramar (horas)"
              :text="helpCopy.cutoff"
            />
          </div>
          <input
            id="general-cutoff-input"
            v-model.number="generalCutoff"
            data-testid="general-cutoff-input"
            type="number"
            min="1"
            max="168"
            step="1"
            class="field"
          />
        </div>
        <div class="grid gap-1">
          <div class="flex items-center gap-1.5">
            <label for="general-interval-input" class="block">
              Intervalo entre horas de inicio (minutos)
            </label>
            <AppInfoHelp
              label="Intervalo entre horas de inicio (minutos)"
              :text="helpCopy.interval"
            />
          </div>
          <input
            id="general-interval-input"
            v-model.number="generalInterval"
            data-testid="general-interval-input"
            type="number"
            min="5"
            max="240"
            step="5"
            class="field"
          />
        </div>
        <p v-if="generalBookingError" role="alert" class="text-xs text-[var(--color-danger)]">
          {{ generalBookingError }}
        </p>
      </div>
      <template #actions>
        <AppButton size="sm" variant="ghost" data-testid="general-booking-cancel" @click="cancelGeneralBooking">
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="general-booking-save" @click="saveGeneralBooking">
          Guardar
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="openEditor === 'general-policy'"
      title="Permisos de bloqueo"
      @close="cancelGeneralPolicy"
    >
      <div
        v-if="openEditor === 'general-policy'"
        data-testid="general-permissions-editor"
        class="grid gap-2 text-sm"
      >
        <fieldset class="grid gap-2">
          <legend class="text-sm font-medium text-ink">
            <span class="inline-flex items-center gap-1.5">
              Quién puede bloquear
              <AppInfoHelp label="Quién puede bloquear" :text="helpCopy.generalBlocking" />
            </span>
          </legend>
          <label class="flex items-center gap-2">
            <input v-model="generalPolicy.mode" type="radio" value="all" /> Todos los profesionales
          </label>
          <label class="flex items-center gap-2">
            <input v-model="generalPolicy.mode" type="radio" value="none" /> Nadie
          </label>
          <label class="flex items-center gap-2">
            <input v-model="generalPolicy.mode" type="radio" value="some" /> Solo los seleccionados
          </label>
        </fieldset>
        <div v-if="generalPolicy.mode === 'some'">
          <div class="flex items-center gap-1.5">
            <label for="block-allowed-input" class="block text-sm font-medium text-ink">
              Profesionales habilitados
            </label>
            <AppInfoHelp
              label="Profesionales habilitados"
              :text="helpCopy.enabledProfessionals"
            />
          </div>
          <AppAutocomplete
            id="block-allowed"
            v-model="generalPolicy.ids"
            label=""
            :options="options"
            placeholder="Buscar por nombre"
          />
        </div>
        <p v-if="generalPolicyError" role="alert" class="text-xs text-[var(--color-danger)]">
          {{ generalPolicyError }}
        </p>
      </div>
      <template #actions>
        <AppButton size="sm" variant="ghost" data-testid="general-policy-cancel" @click="cancelGeneralPolicy">
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="general-policy-save" @click="saveGeneralPolicy">
          Guardar
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="openEditor === 'person-lead' && !!person"
      title="Anticipación de reservas"
      :description="person?.name"
      @close="cancelPersonLead"
    >
      <div v-if="openEditor === 'person-lead' && person" data-testid="person-lead-editor" class="grid gap-2 text-sm">
        <div class="flex flex-wrap items-center gap-1.5">
          <label class="flex items-center gap-2">
            <input
              type="checkbox"
              data-testid="person-lead-override"
              :checked="!!personLead"
              @change="personLead = ($event.target as HTMLInputElement).checked ? { ...(personRules?.individual ?? personRules?.general ?? generalRule) } : null"
            />
            Plazo propio para {{ person.name }}
          </label>
          <AppInfoHelp label="Plazo propio" :text="helpCopy.personLead" />
        </div>
        <LeadTimeFields
          v-if="personLead"
          v-model="personLead"
          label="Plazo personalizado"
          :help="helpCopy.lead"
        />
        <p v-if="personLeadError" role="alert" class="text-xs text-[var(--color-danger)]">
          {{ personLeadError }}
        </p>
      </div>
      <template #actions>
        <AppButton size="sm" variant="ghost" data-testid="person-lead-cancel" @click="cancelPersonLead">
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="person-lead-save" @click="savePersonLead">
          Guardar
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="openEditor === 'person-permission' && !!person"
      title="Permisos de bloqueo"
      :description="person?.name"
      @close="cancelPersonPermission"
    >
      <div
        v-if="openEditor === 'person-permission' && person"
        data-testid="person-permissions-editor"
        class="grid gap-2 text-sm"
      >
        <fieldset class="grid gap-2">
          <legend class="text-sm font-medium text-ink">
            <span class="inline-flex items-center gap-1.5">
              Permisos propios
              <AppInfoHelp label="Permisos propios" :text="helpCopy.personPermissions" />
            </span>
          </legend>
          <label class="flex items-center gap-2">
            <input
              type="radio"
              name="person-permission"
              value="inherit"
              data-testid="permission-inherit"
              :checked="personPermissionDraft === 'inherit'"
              @change="personPermissionDraft = 'inherit'"
            />
            Usar configuración general
          </label>
          <label class="flex items-center gap-2">
            <input
              type="radio"
              name="person-permission"
              value="allow"
              data-testid="permission-allow"
              :checked="personPermissionDraft === 'allow'"
              @change="personPermissionDraft = 'allow'"
            />
            Permitir
          </label>
          <label class="flex items-center gap-2">
            <input
              type="radio"
              name="person-permission"
              value="deny"
              data-testid="permission-deny"
              :checked="personPermissionDraft === 'deny'"
              @change="personPermissionDraft = 'deny'"
            />
            No permitir
          </label>
        </fieldset>
      </div>
      <template #actions>
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="person-permissions-cancel"
          @click="cancelPersonPermission"
        >
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="person-permissions-save" @click="savePersonPermission">
          Guardar
        </AppButton>
      </template>
    </AppModal>

    <AppModal :open="!!pendingAction" title="Cambios sin guardar" @close="keepEditing">
      <div data-testid="admin-unsaved-confirm" role="alert" class="text-sm text-ink">
        Hay cambios sin guardar. Si continúas, se descartan.
      </div>
      <template #actions>
        <AppButton size="sm" variant="ghost" data-testid="admin-unsaved-keep" @click="keepEditing">
          Seguir editando
        </AppButton>
        <AppButton size="sm" data-testid="admin-unsaved-discard" @click="discardPending">
          Descartar y continuar
        </AppButton>
      </template>
    </AppModal>

    <AppOperationFeedback
      :toast="toast"
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledge"
    />
  </div>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  min-width: 0;
  border-radius: 0.5rem;
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  color: var(--color-ink);
  padding: 0.5rem 0.65rem;
  font-size: 0.875rem;
}
.modal-body {
  max-height: 65dvh;
  min-width: 0;
  overflow-y: auto;
  padding: 2px;
}
</style>
