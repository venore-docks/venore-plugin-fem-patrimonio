"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
} from "@venore/plugin-sdk/ui";
import { deleteFreeLabelsAction } from "../actions";

// "Apagar" das etiquetas livres de um lote (só o administrador do setor). Com todas livres, some o lote; com algumas
// em uso, só as livres. Pede confirmação: não dá para desfazer, e os códigos do fim podem sair de novo num lote seguinte.
export function DeleteLabelsButton({ sector, batchId, free, total, listHref }: { sector: string; batchId: number; free: number; total: number; listHref: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();
  const whole = free === total;

  function confirm() {
    startTransition(async () => {
      const result = await deleteFreeLabelsAction({ sector, batchId });
      setOpen(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { deleted, batchDeleted } = result.data;
      toast.success(batchDeleted ? `Lote ${batchId} apagado.` : deleted === 1 ? "1 etiqueta apagada." : `${deleted} etiquetas apagadas.`);
      if (batchDeleted) router.push(listHref);
      else startTransition(() => router.refresh());
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" className="text-muted-foreground hover:text-destructive">
          {whole ? "Apagar lote" : "Apagar livres"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{whole ? `Apagar o lote ${batchId}?` : `Apagar ${free === 1 ? "a etiqueta livre" : `as ${free} etiquetas livres`} do lote ${batchId}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {whole ? "As etiquetas e o lote somem de vez e não dá para desfazer." : "As que já estão em equipamentos ficam; as livres somem de vez e não dá para desfazer."} Jogue fora as folhas já
            impressas: um lote novo pode sair com os mesmos códigos. Etiqueta que já passou por um equipamento fica.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={busy} onClick={confirm}>
            {busy ? "Apagando…" : "Apagar"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
