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
import type { PatrimonioActionResult } from "../actions";

// "Apagar" de um cadastro de apoio (categoria, unidade, bloco, local, fornecedor), ao lado de "Desativar". Pede
// confirmação num diálogo; o servidor só apaga o que nunca foi usado e, se já foi, diz por quê e sugere desativar.
export function DeleteRecordButton({ what, name, action, done, blocked }: { what: string; name: string; action: () => Promise<PatrimonioActionResult<{ id: string }>>; done: string; /** Já se sabe que não dá para apagar: o diálogo explica em vez de oferecer o botão. */ blocked?: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setOpen(false);
        toast.error(result.error);
        return;
      }
      setOpen(false);
      toast.success(done);
      startTransition(() => router.refresh());
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <button type="button" className="min-h-9 shrink-0 rounded-md px-2 text-sm text-muted-foreground hover:text-destructive">
          Apagar
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Apagar {what} “{name}”?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {blocked ?? "Some de vez da lista e não dá para desfazer. Só se apaga o que nunca foi usado; se já foi, o sistema avisa e você pode desativar em vez de apagar."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{blocked ? "Entendi" : "Cancelar"}</AlertDialogCancel>
          {!blocked && (
            <Button type="button" variant="destructive" disabled={busy} onClick={confirm}>
              {busy ? "Apagando…" : "Apagar"}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
