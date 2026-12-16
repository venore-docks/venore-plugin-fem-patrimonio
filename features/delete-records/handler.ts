import "server-only";
import { requirePlaces, requireSector } from "../../shared/access";
import { failure } from "../../shared/results";
import { deleteRecord, type DeleteRecordResult } from "./service";

// Categoria: o administrador do setor dela. Local e fornecedor: quem cria e corrige locais. Unidade e bloco: quem
// administra os locais (como criar e desativar).

export async function deleteCategoryHandler(input: { sector?: unknown; categoryId?: unknown }): Promise<DeleteRecordResult> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return deleteRecord("category", String(input.categoryId ?? ""), access.data);
}

export async function deletePlaceHandler(input: { kind?: unknown; id?: unknown }): Promise<DeleteRecordResult> {
  const kind = input.kind === "unit" || input.kind === "area" || input.kind === "location" || input.kind === "supplier" ? input.kind : null;
  if (!kind) return failure("VALIDATION", "Cadastro desconhecido.");
  const access = await requirePlaces(kind === "unit" || kind === "area" ? "manage" : "edit");
  if (!access.success) return access;
  return deleteRecord(kind, String(input.id ?? ""));
}
