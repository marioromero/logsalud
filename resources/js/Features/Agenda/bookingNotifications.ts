import { ref } from "vue";

export type BookingEmailStatus = "sent" | "failed";

export interface SyntheticBookingEmail {
  bookingId: string;
  practiceId: string;
  recipientEmail: string;
  /** Opaque capability for the private same-runtime management link. Never displayed raw. */
  token: string;
  status: BookingEmailStatus;
  attempts: number;
  createdAt: string;
  sentAt: string | null;
  simulated: true;
}

export interface BookingEmailOutcome {
  status: BookingEmailStatus;
  attempts: number;
  alreadySent: boolean;
  message: string;
}

const records = new Map<string, SyntheticBookingEmail>();

/** Reactive in-memory QA inbox; nothing here touches browser storage or a transport. */
export const syntheticBookingEmails = ref<SyntheticBookingEmail[]>([]);

function syncInbox(): void {
  syntheticBookingEmails.value = Array.from(records.values()).map((record) => ({ ...record }));
}

function outcomeFor(record: SyntheticBookingEmail, alreadySent = false): BookingEmailOutcome {
  if (record.status === "sent") {
    return {
      status: "sent",
      attempts: record.attempts,
      alreadySent,
      message: "Correo de confirmación simulado.",
    };
  }
  return {
    status: "failed",
    attempts: record.attempts,
    alreadySent: false,
    message: "No se pudo enviar el correo de confirmación simulado. Puedes reintentar el envío.",
  };
}

export function sendBookingConfirmationEmail(input: {
  practiceId: string;
  bookingId: string;
  recipientEmail: string;
  token: string;
  simulateFailure?: boolean;
}): BookingEmailOutcome {
  const existing = records.get(input.bookingId);
  if (existing) {
    return outcomeFor(existing, existing.status === "sent");
  }
  const now = new Date().toISOString();
  const failed = Boolean(input.simulateFailure);
  const record: SyntheticBookingEmail = {
    bookingId: input.bookingId,
    practiceId: input.practiceId,
    recipientEmail: input.recipientEmail,
    token: input.token,
    status: failed ? "failed" : "sent",
    attempts: 1,
    createdAt: now,
    sentAt: failed ? null : now,
    simulated: true,
  };
  records.set(record.bookingId, record);
  syncInbox();
  return outcomeFor(record);
}

export function retryBookingConfirmationEmail(
  bookingId: string,
  options?: { simulateFailure?: boolean },
): BookingEmailOutcome | null {
  const existing = records.get(bookingId);
  if (!existing) {
    return null;
  }
  if (existing.status === "sent") {
    return outcomeFor(existing, true);
  }
  existing.attempts += 1;
  if (!options?.simulateFailure) {
    existing.status = "sent";
    existing.sentAt = new Date().toISOString();
  }
  records.set(bookingId, existing);
  syncInbox();
  return outcomeFor(existing);
}

export function getSyntheticBookingEmail(bookingId: string): SyntheticBookingEmail | null {
  const record = records.get(bookingId);
  return record ? { ...record } : null;
}
