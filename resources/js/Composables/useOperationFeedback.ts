import { ref } from "vue";

export interface OperationToast {
  id: number;
  message: string;
}

export interface OperationAckInput {
  title: string;
  message: string;
  details?: string[];
  tone?: "default" | "danger";
}

export interface OperationAck extends OperationAckInput {
  id: number;
  tone: "default" | "danger";
}

/**
 * Shared state for the two approved LogSalud operation-result patterns (D-089):
 * brief lower-corner toast for immediate direct actions and one acknowledgement
 * modal with Aceptar for form/substantive task results.
 */
export function useOperationFeedback() {
  const toast = ref<OperationToast | null>(null);
  const ack = ref<OperationAck | null>(null);
  let sequence = 0;

  function showToast(message: string): void {
    const text = message.trim();
    if (!text) {
      return;
    }
    sequence += 1;
    toast.value = { id: sequence, message: text };
  }

  function dismissToast(): void {
    toast.value = null;
  }

  function showAck(input: OperationAckInput | string): void {
    const normalized: OperationAckInput =
      typeof input === "string" ? { title: "Operación completada", message: input } : input;
    const message = normalized.message.trim();
    if (!message) {
      return;
    }
    sequence += 1;
    ack.value = {
      id: sequence,
      title: normalized.title.trim() || "Resultado de la operación",
      message,
      ...(normalized.details && normalized.details.length
        ? { details: normalized.details.map((item) => item.trim()).filter(Boolean) }
        : {}),
      tone: normalized.tone === "danger" ? "danger" : "default",
    };
  }

  function acknowledge(): void {
    ack.value = null;
  }

  return {
    toast,
    ack,
    showToast,
    dismissToast,
    showAck,
    acknowledge,
  };
}
