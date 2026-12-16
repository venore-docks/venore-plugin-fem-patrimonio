"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { ASSET_STATUSES, STATUS_LABEL, type AssetStatus, type LocationOption, type SupplierOption } from "../../contracts/types";
import { editAssetHref } from "../../shared/links";
import { changeAssetStatusAction, lendAssetAction, moveAssetAction, returnAssetAction, updateMaintenanceAction } from "../actions";
import { FIELD_CLASS, Field } from "./fields";
import { useRun } from "./use-run";

type Panel = "move" | "status" | "lend" | "return" | "maintenance" | null;

const isMaintenance = (status: string) => status === "maintenance" || status === "waiting_part";

type Maintenance = { dueOn: string | null; supplierId: string | null; note: string };

/** Retorno previsto, assistência e o que se aguarda: ao entrar em manutenção e ao corrigir a manutenção em aberto. */
function MaintenanceFields({ suppliers, current }: { suppliers: SupplierOption[]; current?: Maintenance | null }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Retorno previsto" optional hint="Passou do dia, o equipamento entra em Pedem atenção.">
          <Input type="date" name="maintenanceDueOn" defaultValue={current?.dueOn ?? ""} />
        </Field>
        <Field label="Assistência ou fornecedor" optional>
          <select name="maintenanceSupplierId" defaultValue={current?.supplierId ?? ""} className={FIELD_CLASS}>
            <option value="">Nenhum (conserto interno)</option>
            {suppliers
              .filter((supplier) => supplier.active || supplier.id === current?.supplierId)
              .map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
          </select>
        </Field>
      </div>
      <Field label="O que se aguarda" optional>
        <Input name="maintenanceNote" defaultValue={current?.note ?? ""} placeholder="Ex.: placa-mãe encomendada; orçamento" maxLength={200} />
      </Field>
    </>
  );
}

type Props = {
  sector: string;
  assetId: string;
  locationId: string;
  status: AssetStatus;
  /** Com quem está emprestado; null = não está. */
  loanedTo: string | null;
  locations: LocationOption[];
  suppliers: SupplierOption[];
  /** Manutenção em aberto (só em "em manutenção" ou "aguardando peça"). */
  maintenance: Maintenance | null;
  canMove: boolean;
  canEdit: boolean;
  canLend: boolean;
};

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

// Ações secundárias da ficha, recolhidas ("Mais ações"). Local, situação, empréstimo e devolução gravam direto, com
// "Desfazer" no aviso.
export function AssetMoreActions({ sector, assetId, locationId, status, loanedTo, locations, suppliers, maintenance, canMove, canEdit, canLend }: Props) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [nextStatus, setNextStatus] = useState("");
  const { busy, run } = useRun();
  const lendable = canLend && status !== "retired";
  if (!canMove && !canEdit && !lendable) return null;
  const toggle = (next: Exclude<Panel, null>) => setPanel(panel === next ? null : next);
  const close = () => setPanel(null);

  function move(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => moveAssetAction({ assetId, locationId: text(form, "locationId"), reason: text(form, "reason") }), { message: "Mudança de local registrada.", undoEventId: (data) => data.eventId, onDone: close });
  }

  function changeStatus(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const details = isMaintenance(nextStatus) ? { maintenanceDueOn: text(form, "maintenanceDueOn"), maintenanceSupplierId: text(form, "maintenanceSupplierId"), maintenanceNote: text(form, "maintenanceNote") } : {};
    run(() => changeAssetStatusAction({ assetId, status: nextStatus, reason: text(form, "reason"), ...details }), {
      message: nextStatus === "retired" ? "Baixa registrada." : "Situação registrada.",
      undoEventId: (data) => data.eventId,
      onDone: () => {
        close();
        setNextStatus("");
      },
    });
  }

  function saveMaintenance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => updateMaintenanceAction({ assetId, dueOn: text(form, "maintenanceDueOn"), supplierId: text(form, "maintenanceSupplierId"), note: text(form, "maintenanceNote") }), { message: "Manutenção atualizada.", onDone: close });
  }

  function lend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => lendAssetAction({ assetId, borrower: text(form, "borrower"), dueOn: text(form, "dueOn"), note: text(form, "note") }), { message: "Empréstimo registrado.", undoEventId: (data) => data.eventId, onDone: close });
  }

  function giveBack(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => returnAssetAction({ assetId, note: text(form, "note") }), { message: "Devolução registrada.", undoEventId: (data) => data.eventId, onDone: close });
  }

  const cancel = (
    <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={close}>
      Cancelar
    </button>
  );

  return (
    <details className="border-t pt-3" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="-my-1.5 cursor-pointer py-1.5 text-sm text-muted-foreground hover:text-foreground">Mais ações</summary>
      <div className="mt-3 flex flex-wrap gap-2">
        {lendable && !loanedTo && (
          <Button type="button" variant="outline" size="sm" onClick={() => toggle("lend")} aria-expanded={panel === "lend"}>
            Emprestar
          </Button>
        )}
        {lendable && loanedTo && (
          <Button type="button" variant="outline" size="sm" onClick={() => toggle("return")} aria-expanded={panel === "return"}>
            Registrar devolução
          </Button>
        )}
        {canMove && (
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => toggle("move")} aria-expanded={panel === "move"}>
              Mudar de local
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => toggle("status")} aria-expanded={panel === "status"}>
              Mudar situação
            </Button>
            {isMaintenance(status) && (
              <Button type="button" variant="outline" size="sm" onClick={() => toggle("maintenance")} aria-expanded={panel === "maintenance"}>
                Atualizar manutenção
              </Button>
            )}
          </>
        )}
        {canEdit && (
          <Button variant="outline" size="sm" asChild>
            <Link href={editAssetHref(sector, assetId)}>Corrigir cadastro</Link>
          </Button>
        )}
      </div>

      {panel === "lend" && (
        <form onSubmit={lend} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Para quem">
              <Input name="borrower" placeholder="Nome de quem leva" maxLength={80} required />
            </Field>
            <Field label="Devolução combinada" optional>
              <Input type="date" name="dueOn" />
            </Field>
          </div>
          <Field label="Observação" optional>
            <Input name="note" placeholder="Ex.: aula de campo; leva o carregador" maxLength={200} />
          </Field>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              Registrar empréstimo
            </Button>
            {cancel}
          </div>
        </form>
      )}

      {panel === "return" && (
        <form onSubmit={giveBack} className="mt-4 space-y-4">
          <Field label="Observação" optional hint={`Está com ${loanedTo}.`}>
            <Input name="note" placeholder="Ex.: voltou sem a capa" maxLength={200} />
          </Field>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              Registrar devolução
            </Button>
            {cancel}
          </div>
        </form>
      )}

      {panel === "move" && (
        <form onSubmit={move} className="mt-4 space-y-4">
          <Field label="Para onde foi">
            <select name="locationId" defaultValue="" className={FIELD_CLASS} required>
              <option value="">Escolha o local…</option>
              {locations
                .filter((location) => location.active && location.id !== locationId)
                .map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.label}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Motivo" optional>
            <Input name="reason" placeholder="Ex.: recolhido para a oficina" maxLength={200} />
          </Field>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              Registrar mudança
            </Button>
            {cancel}
          </div>
        </form>
      )}

      {panel === "maintenance" && (
        <form onSubmit={saveMaintenance} className="mt-4 space-y-4">
          <MaintenanceFields suppliers={suppliers} current={maintenance} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              Salvar
            </Button>
            {cancel}
          </div>
        </form>
      )}

      {panel === "status" && (
        <form onSubmit={changeStatus} className="mt-4 space-y-4">
          <Field label="Nova situação">
            <select value={nextStatus} onChange={(event) => setNextStatus(event.target.value)} className={FIELD_CLASS} required>
              <option value="">Escolha…</option>
              {ASSET_STATUSES.filter((option) => option !== status).map((option) => (
                <option key={option} value={option}>
                  {option === "retired" ? "Baixado (dar baixa)" : STATUS_LABEL[option]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Motivo" optional={nextStatus !== "retired"} hint={nextStatus === "retired" ? "O equipamento sai da lista do dia a dia e continua consultável em Baixados." : undefined}>
            <Input name="reason" placeholder={nextStatus === "retired" ? "Ex.: sem conserto; laudo de 12/2026" : "Ex.: aguardando avaliação"} maxLength={200} required={nextStatus === "retired"} />
          </Field>
          {isMaintenance(nextStatus) && <MaintenanceFields suppliers={suppliers} current={isMaintenance(status) ? maintenance : null} />}
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              Registrar
            </Button>
            {cancel}
          </div>
        </form>
      )}
    </details>
  );
}
