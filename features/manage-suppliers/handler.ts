import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SupplierListItem } from "../../contracts/types";
import { requirePlaces } from "../../shared/access";
import { getSuppliers, saveSupplier, type SaveSupplierInput } from "./service";

// Tela de fornecedores (/patrimonio/fornecedores): a mesma porta dos locais e das equipes (listas da instituição).

export async function getSuppliersHandler(): Promise<OperationResult<SupplierListItem[]>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return getSuppliers();
}

export async function saveSupplierHandler(input: SaveSupplierInput): Promise<OperationResult<{ id: string }>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return saveSupplier({ ...input, id: input.id ? String(input.id) : null });
}
