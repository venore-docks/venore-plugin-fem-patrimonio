"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Trash2 } from "lucide-react";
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
  Input,
} from "@venore/plugin-sdk/ui";
import { formatAssetNumber, normalizeAssetNumber } from "../../shared/rules/asset-number";
import { changeAssetStatusAction, deleteAssetAction } from "../actions";
import { Field } from "./fields";
import { useRun } from "./use-run";

type Props = {
  assetId: string;
  assetName: string;
  assetNumber: string;
  /** Pode dar baixa (liberação de mudar local e situação) e o equipamento ainda não foi baixado. */
  canRetire: boolean;
  /** Emprestado não se baixa: o botão avisa em vez de abrir o formulário. */
  loaned: boolean;
  /** Só o administrador do setor apaga. */
  canDelete: boolean;
  /** Para onde ir depois de apagar (a lista de equipamentos do setor). */
  afterDeleteHref: string;
};

// Tirar o equipamento de uso, na ficha. "Dar baixa" é o arquivo: ele sai da lista do dia a dia, continua em Baixados e
// a baixa se desfaz. "Apagar" é só para cadastro errado ou de teste: some de vez, com o histórico; por isso o diálogo
// pede o número de patrimônio digitado. As duas ações pedem confirmação num diálogo, contra o toque sem querer.
export function AssetRemoveActions({ assetId, assetName, assetNumber, canRetire, loaned, canDelete, afterDeleteHref }: Props) {
  if (!canRetire && !canDelete) return null;
  return (
    <>
      {canRetire && <RetireDialog assetId={assetId} assetName={assetName} loaned={loaned} />}
      {canDelete && <DeleteDialog assetId={assetId} assetName={assetName} assetNumber={assetNumber} afterDeleteHref={afterDeleteHref} />}
    </>
  );
}

function RetireDialog({ assetId, assetName, loaned }: { assetId: string; assetName: string; loaned: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { busy, run } = useRun();
  const ready = reason.trim().length >= 3;

  function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    run(() => changeAssetStatusAction({ assetId, status: "retired", reason }), {
      message: "Baixa registrada. O equipamento está em Baixados.",
      undoEventId: (data) => data.eventId,
      onDone: () => {
        setOpen(false);
        setReason("");
      },
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline">
          <Archive className="size-4" />
          Dar baixa
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        {loaned ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Equipamento emprestado</AlertDialogTitle>
              <AlertDialogDescription>Registre a devolução de “{assetName}” (em Mais ações) antes de dar baixa.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Entendi</AlertDialogCancel>
            </AlertDialogFooter>
          </>
        ) : (
          <form onSubmit={confirm} className="space-y-4">
            <AlertDialogHeader>
              <AlertDialogTitle>Dar baixa em “{assetName}”?</AlertDialogTitle>
              <AlertDialogDescription>O equipamento sai da lista do dia a dia e continua consultável em Baixados, com todo o histórico. Dá para desfazer logo depois, ou mudando a situação na ficha.</AlertDialogDescription>
            </AlertDialogHeader>
            <Field label="Motivo">
              <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ex.: sem conserto; laudo de 12/2026" maxLength={200} autoFocus required />
            </Field>
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={busy}>
                Cancelar
              </AlertDialogCancel>
              <Button type="submit" disabled={busy || !ready}>
                {busy ? "Registrando…" : "Dar baixa"}
              </Button>
            </AlertDialogFooter>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteDialog({ assetId, assetName, assetNumber, afterDeleteHref }: { assetId: string; assetName: string; assetNumber: string; afterDeleteHref: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, startTransition] = useTransition();
  const shown = formatAssetNumber(assetNumber);
  const ready = normalizeAssetNumber(typed) === normalizeAssetNumber(assetNumber);

  function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    startTransition(async () => {
      const result = await deleteAssetAction({ assetId, confirmation: typed });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`“${assetName}” foi apagado.`);
      setOpen(false);
      router.push(afterDeleteHref);
      router.refresh();
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setTyped("");
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="text-destructive hover:text-destructive">
          <Trash2 className="size-4" />
          Apagar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form onSubmit={confirm} className="space-y-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar “{assetName}” de vez?</AlertDialogTitle>
            <AlertDialogDescription>
              Use só para cadastro errado ou de teste. O equipamento some do sistema com todo o histórico, vínculos, conferências e chamados ligados a ele. Não há como desfazer. A etiqueta volta a ficar livre e o número de patrimônio pode ser usado de novo. Para um equipamento que existiu e saiu de uso, use “Dar baixa”.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label={`Para confirmar, digite o número de patrimônio: ${shown}`}>
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={shown} autoComplete="off" autoFocus />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={busy}>
              Cancelar
            </AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={busy || !ready}>
              {busy ? "Apagando…" : "Apagar de vez"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
