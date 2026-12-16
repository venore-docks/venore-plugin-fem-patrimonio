import type { OperationResult } from "@venore/plugin-sdk";
import { failure, ok } from "./results";
import type { Unit } from "./stores/unit-of-work";

/**
 * Fornecedor escolhido numa tela: precisa existir e estar ativo (o que já estava no equipamento continua valendo
 * mesmo desativado). Vazio = nenhum.
 */
export async function resolveSupplier(unit: Unit, supplierId: unknown, currentId: string | null = null): Promise<OperationResult<{ id: string; name: string } | null>> {
  const id = String(supplierId ?? "");
  if (!id) return ok(null);
  const found = await unit.findSupplier(id);
  if (!found || (!found.active && found.id !== currentId)) return failure("VALIDATION", "Fornecedor não encontrado.");
  return ok({ id: found.id, name: found.name });
}

/** O nome do fornecedor anotado hoje, para o histórico. */
export async function supplierName(unit: Unit, supplierId: string | null): Promise<string | null> {
  return supplierId ? ((await unit.findSupplier(supplierId))?.name ?? null) : null;
}
