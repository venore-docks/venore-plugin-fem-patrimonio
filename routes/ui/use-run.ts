"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { reverseAssetEventAction, reverseStockMovementAction, type PatrimonioActionResult } from "../actions";

// Mudança sem diálogo de confirmação (regra de design do core): executa direto e oferece "Desfazer" no aviso. Desfazer
// aqui é um estorno: o registro e o estorno ficam os dois no histórico. O `router.refresh()` roda na mesma transição
// do botão, para ele seguir ocupado até a tela atualizar.
/** Tempo do aviso com "Desfazer": mais que o padrão, para dar tempo de ler e tocar no celular. */
export const UNDO_TOAST_MS = 10_000;

export function useRun() {
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  function undo(target: { eventId: string } | { movementId: string }) {
    startTransition(async () => {
      const reason = "Desfeito logo depois do registro";
      const result = "eventId" in target ? await reverseAssetEventAction({ eventId: target.eventId, reason }) : await reverseStockMovementAction({ movementId: target.movementId, reason });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Desfeito. O estorno ficou no histórico.");
      startTransition(() => router.refresh());
    });
  }

  function run<T>(
    action: () => Promise<PatrimonioActionResult<T>>,
    options: { message: string | ((data: T) => string); undoEventId?: (data: T) => string | null; undoMovementId?: (data: T) => string | null; onDone?: (data: T) => void },
  ) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const eventId = options.undoEventId?.(result.data) ?? null;
      const movementId = options.undoMovementId?.(result.data) ?? null;
      const target = eventId ? { eventId } : movementId ? { movementId } : null;
      const message = typeof options.message === "function" ? options.message(result.data) : options.message;
      toast.success(message, target ? { duration: UNDO_TOAST_MS, action: { label: "Desfazer", onClick: () => undo(target) } } : undefined);
      options.onDone?.(result.data);
      startTransition(() => router.refresh());
    });
  }

  return { busy, run, router };
}
