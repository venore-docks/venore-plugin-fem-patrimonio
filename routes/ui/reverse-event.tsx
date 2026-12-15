"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import { reverseAssetEventAction, reverseStockMovementAction } from "../actions";

// "Estornar" num registro do histórico (de um equipamento ou de um item de estoque). O estorno não tem volta (ele
// mesmo não se estorna), então pede confirmação, aqui na própria linha.
export function ReverseEvent({ target }: { target: { eventId: string } | { movementId: string } }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, startTransition] = useTransition();

  function reverse() {
    startTransition(async () => {
      const result = "eventId" in target ? await reverseAssetEventAction({ eventId: target.eventId }) : await reverseStockMovementAction({ movementId: target.movementId });
      if (!result.ok) {
        toast.error(result.error);
        setConfirming(false);
        return;
      }
      toast.success("Estornado. O registro e o estorno ficam no histórico.");
      setConfirming(false);
      startTransition(() => router.refresh());
    });
  }

  if (!confirming) {
    return (
      <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setConfirming(true)}>
        Estornar
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-3 text-xs text-foreground">
      Desfazer este registro?
      <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={reverse}>
        {busy ? "Estornando…" : "Estornar"}
      </Button>
      <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirming(false)}>
        Cancelar
      </button>
    </span>
  );
}
