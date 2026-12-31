import { ref } from "vue";
import type { ConsentRequest } from "../Shared/patients";

export type ConsentEmailStatus = "sent" | "failed";

export interface SyntheticConsentEmail {
  requestId: string;
  practiceId: string;
  owner: "patient" | "booking";
  kind: "consent_request";
  recipient: "patient" | "representative";
  recipientEmail: string;
  /** Opaque email capability for the existing consent route. Never displayed raw. */
  token: string;
  status: ConsentEmailStatus;
  attempts: number;
  createdAt: string;
  sentAt: string | null;
  lastAttemptAt: string;
  simulated: true;
}

export interface ConsentEmailOutcome {
  requestId: string;
  status: ConsentEmailStatus;
  attempts: number;
  message: string;
}

const records = new Map<string, SyntheticConsentEmail>();

/** Reactive in-memory QA inbox; nothing here touches browser storage or a transport. */
export const syntheticConsentEmails = ref<SyntheticConsentEmail[]>([]);

function syncInbox(): void {
  syntheticConsentEmails.value = Array.from(records.values()).map((record) => ({
    ...record,
  }));
}

function outcomeFor(record: SyntheticConsentEmail): ConsentEmailOutcome {
  if (record.status === "sent") {
    return {
      requestId: record.requestId,
      status: "sent",
      attempts: record.attempts,
      message: "Solicitud de consentimiento simulada.",
    };
  }
  return {
    requestId: record.requestId,
    status: "failed",
    attempts: record.attempts,
    message: "No se pudo enviar el correo de consentimiento simulado.",
  };
}

/**
 * Records the shared authorized consent send-attempt outcome for the QA inbox.
 * One record represents the existing request and its current delivery validity;
 * a failed attempt never creates or broadens a token or successful delivery.
 */
export function recordConsentEmailAttempt(input: {
  practiceId: string;
  owner: "patient" | "booking";
  request: ConsentRequest;
  success: boolean;
}): ConsentEmailOutcome {
  const existing = records.get(input.request.id);
  const record: SyntheticConsentEmail = {
    requestId: input.request.id,
    practiceId: input.practiceId,
    owner: input.owner,
    kind: "consent_request",
    recipient: input.request.recipient,
    recipientEmail: input.request.recipientEmail,
    token: input.request.directToken,
    status: input.success ? "sent" : "failed",
    attempts: input.request.attempts,
    createdAt: existing?.createdAt ?? input.request.createdAt,
    sentAt: input.success ? input.request.sentAt : null,
    lastAttemptAt: input.request.lastAttemptAt ?? input.request.updatedAt,
    simulated: true,
  };
  records.set(record.requestId, record);
  syncInbox();
  return outcomeFor(record);
}

export function getSyntheticConsentEmail(requestId: string): SyntheticConsentEmail | null {
  const record = records.get(requestId);
  return record ? { ...record } : null;
}
