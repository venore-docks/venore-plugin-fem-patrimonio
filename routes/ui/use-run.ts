"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { reverseAssetEventAction, type PatrimonioActionResult } from "../actions";

// Mudança sem diálogo de confirmação (regra de design do core): executa direto e oferece "Desfazer" no aviso. Desfazer
// aqui é um estorno: o registro e o estorno ficam os dois no histórico. O `router.refresh()` roda na mesma transição
// do botão, para ele seguir ocupado até a tela atualizar.
/** Tempo do aviso com "Desfazer": mais que o padrão, para dar tempo de ler e tocar no celular. */
export const UNDO_TOAST_MS = 10_000;

export function useRun() {
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  function undo(eventId: string) {
    startTransition(async () => {
      const result = await reverseAssetEventAction({ eventId, reason: "Desfeito logo depois do registro" });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Desfeito. O estorno ficou no histórico.");
      startTransition(() => router.refresh());
    });
  }

  function run<T>(action: () => Promise<PatrimonioActionResult<T>>, options: { message: string; undoEventId?: (data: T) => string | null; onDone?: (data: T) => void }) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const eventId = options.undoEventId?.(result.data) ?? null;
      toast.success(options.message, eventId ? { duration: UNDO_TOAST_MS, action: { label: "Desfazer", onClick: () => undo(eventId) } } : undefined);
      options.onDone?.(result.data);
      startTransition(() => router.refresh());
    });
  }

  return { busy, run, router };
}
