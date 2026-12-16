"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import type { InventoryDetail, InventoryItemView } from "../../contracts/types";
import { assetHref } from "../../shared/links";
import { TICKET_ASSET_READ_EVENT } from "../../shared/rules/tickets";
import { closeInventoryAction, moveAssetAction, scanInventoryAction, unmarkInventoryItemAction, type PatrimonioActionResult } from "../actions";
import { TicketAssetScanner } from "./ticket-asset-scanner";
import { UNDO_TOAST_MS } from "./use-run";
import { formatAssetNumber } from "../../shared/rules/asset-number";

// Conferência de um local em andamento: a pessoa lê as etiquetas (câmera ou código) e a lista se acerta sozinha.
// Marcar grava direto e oferece "Desfazer". Encerrar transforma a tela em relatório.

function ItemList({ title, empty, items, sector, action }: { title: string; empty: string; items: InventoryItemView[]; sector: string; action?: (item: InventoryItemView) => React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight text-foreground">
        {title} <span className="text-sm font-normal text-muted-foreground">({items.length})</span>
      </h2>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {items.map((item) => (
            <li key={item.assetId} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1 space-y-0.5">
                <Link href={assetHref(sector, item.assetId)} className="block truncate text-sm font-medium text-foreground hover:underline">
                  {formatAssetNumber(item.assetNumber)} · {item.name}
                </Link>
                <span className="block truncate text-xs text-muted-foreground">
                  {[item.fromLocationName ? `Cadastrado em ${item.fromLocationName}` : null, item.foundByName ? `lido por ${item.foundByName}` : null].filter(Boolean).join(" · ") || "Ainda não lido"}
                </span>
              </span>
              {action?.(item)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function InventoryBoard({ sector, inventory }: { sector: string; inventory: InventoryDetail }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [code, setCode] = useState("");
  const [last, setLast] = useState<{ tone: "ok" | "warning"; text: string } | null>(null);
  const open = inventory.closedAt === null;
  const ref = { sector, inventoryId: inventory.id };

  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);

  function run(action: () => Promise<PatrimonioActionResult<unknown>>, message: string, undo?: () => Promise<PatrimonioActionResult<unknown>>) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(message, undo ? { duration: UNDO_TOAST_MS, action: { label: "Desfazer", onClick: () => run(undo, "Desfeito.") } } : undefined);
      refresh();
    });
  }

  const scan = useCallback(
    (input: { code?: string; assetId?: string }) => {
      startTransition(async () => {
        const result = await scanInventoryAction({ sector, inventoryId: inventory.id, ...input });
        if (!result.ok) {
          setLast({ tone: "warning", text: result.error });
          return;
        }
        const item = `${formatAssetNumber(result.data.assetNumber)} · ${result.data.name}`;
        if (result.data.outcome === "found") setLast({ tone: "ok", text: `Encontrado: ${item}` });
        else if (result.data.outcome === "already") setLast({ tone: "ok", text: `Já estava marcado: ${item}` });
        else setLast({ tone: "warning", text: `Fora do lugar: ${item}${result.data.fromLocationName ? ` (cadastrado em ${result.data.fromLocationName})` : ""}` });
        setCode("");
        refresh();
      });
    },
    [inventory.id, refresh, sector],
  );

  useEffect(() => {
    if (!open) return;
    function onRead(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail === "string") scan({ code: detail });
    }
    window.addEventListener(TICKET_ASSET_READ_EVENT, onRead);
    return () => window.removeEventListener(TICKET_ASSET_READ_EVENT, onRead);
  }, [open, scan]);

  return (
    <div className="space-y-8">
      {open && (
        <section className="space-y-3" aria-label="Ler etiqueta">
          <TicketAssetScanner />
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (code.trim()) scan({ code });
            }}
          >
            <label className="min-w-48 flex-1 space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">Código da etiqueta ou número de patrimônio</span>
              <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Ex.: EVC-DP3" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} className="font-mono uppercase" />
            </label>
            <Button type="submit" disabled={busy}>
              Marcar
            </Button>
          </form>
          {last && (
            <p role="status" className={last.tone === "warning" ? "rounded-lg border border-warning-border bg-warning-soft px-4 py-3 text-sm text-foreground" : "text-sm text-muted-foreground"}>
              {last.text}
            </p>
          )}
        </section>
      )}

      <ItemList
        title={open ? "Faltam ler" : "Não encontrados"}
        empty={open ? "Tudo o que o cadastro diz que está aqui já foi lido." : "Nada faltou: tudo o que deveria estar aqui foi encontrado."}
        items={inventory.missingItems}
        sector={sector}
        action={
          open
            ? (item) => (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => scan({ assetId: item.assetId })}>
                  Marcar como encontrado
                </Button>
              )
            : undefined
        }
      />

      <ItemList
        title="Fora do lugar"
        empty="Nenhum equipamento de outro local foi lido aqui."
        items={inventory.outOfPlaceItems}
        sector={sector}
        action={(item) =>
          item.canMoveHere ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => run(() => moveAssetAction({ assetId: item.assetId, locationId: inventory.locationId, reason: `Encontrado na conferência de ${inventory.locationName}` }), "Mudança de local registrada.")}
            >
              Trazer para este local
            </Button>
          ) : open && item.currentLocationName !== item.fromLocationName ? (
            <span className="text-xs text-muted-foreground">Local já corrigido</span>
          ) : null
        }
      />

      <ItemList
        title="Encontrados"
        empty="Nenhum equipamento lido ainda."
        items={inventory.foundItems}
        sector={sector}
        action={
          open
            ? (item) => (
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-9 text-sm text-muted-foreground hover:underline"
                  onClick={() => run(() => unmarkInventoryItemAction({ ...ref, assetId: item.assetId }), "Desmarcado.", () => scanInventoryAction({ ...ref, assetId: item.assetId }))}
                >
                  Desmarcar
                </button>
              )
            : undefined
        }
      />

      {open && (
        <div className="space-y-2 border-t pt-6">
          <Button type="button" disabled={busy} onClick={() => run(() => closeInventoryAction(ref), "Conferência encerrada.")}>
            Encerrar conferência
          </Button>
          <p className="text-sm text-muted-foreground">Depois de encerrada, a conferência vira relatório e não muda mais. O que não foi lido fica como não encontrado.</p>
        </div>
      )}
    </div>
  );
}
