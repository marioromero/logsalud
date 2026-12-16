import { ref } from "vue";

/** In-preview navigation intent shared by patient and clinical callers. */
export interface ProgramOpenRequest {
  nonce: number;
  patientId?: string;
  attendanceId?: string;
}

let sequence = 0;
export const pendingProgramOpen = ref<ProgramOpenRequest | null>(null);

export function requestProgramOpen(input: Omit<ProgramOpenRequest, "nonce">): void {
  sequence += 1;
  pendingProgramOpen.value = { ...input, nonce: sequence };
}

export function consumeProgramOpen(): ProgramOpenRequest | null {
  const current = pendingProgramOpen.value;
  pendingProgramOpen.value = null;
  return current;
}
