import { ref } from "vue";

/** In-preview navigation intent shared by patient and completed-appointment callers. */
export interface ClinicalOpenRequest {
  nonce: number;
  patientId?: string;
  patientRut?: string;
  appointmentId?: string;
}

let sequence = 0;
export const pendingClinicalOpen = ref<ClinicalOpenRequest | null>(null);

export function requestClinicalOpen(input: Omit<ClinicalOpenRequest, "nonce">): void {
  sequence += 1;
  pendingClinicalOpen.value = { ...input, nonce: sequence };
}

export function consumeClinicalOpen(): ClinicalOpenRequest | null {
  const current = pendingClinicalOpen.value;
  pendingClinicalOpen.value = null;
  return current;
}
