import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SupplierListItem } from "../../contracts/types";
import { failure, ok } from "../../shared/results";
import { cleanText, normalizeForSearch } from "../../shared/rules/text";
import { listSuppliers } from "../../shared/stores/supplier-store";
import { inTransaction } from "../../shared/stores/unit-of-work";

// Fornecedores e assistências da instituição (uma lista para todos os setores): de quem se comprou e para onde o
// equipamento foi em manutenção. Não se apagam (cadastros e histórico apontam para eles): são desativados.

export async function getSuppliers(): Promise<OperationResult<SupplierListItem[]>> {
  return ok((await listSuppliers()).map((row) => ({ id: row.id, name: row.name, contact: row.contact, active: row.active })));
}

export type SaveSupplierInput = { id?: string | null; name: unknown; contact?: unknown; active?: unknown };

export async function saveSupplier(input: SaveSupplierInput): Promise<OperationResult<{ id: string }>> {
  const name = cleanText(input.name, 80);
  const nameKey = normalizeForSearch(name);
  if (!nameKey) return failure("VALIDATION", "Informe o nome do fornecedor.");
  return inTransaction(async (unit) => {
    const current = input.id ? await unit.findSupplier(input.id) : null;
    if (input.id && !current) return failure("NOT_FOUND", "Fornecedor não encontrado.");
    const active = input.active === undefined ? (current?.active ?? true) : Boolean(input.active);
    const contact = input.contact === undefined ? (current?.contact ?? "") : cleanText(input.contact, 200);
    if (active && (await unit.activeSupplierWithKey(nameKey, current?.id ?? null))) return failure("DUPLICATE", `Já existe o fornecedor "${name}".`);
    if (!current) return ok({ id: (await unit.insertSupplier({ name, nameKey, contact })).id });
    await unit.updateSupplier(current.id, { name, nameKey, contact, active });
    return ok({ id: current.id });
  });
}
