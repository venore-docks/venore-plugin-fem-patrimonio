import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type DeleteLabelsResult = OperationResult<{ deleted: number; batchDeleted: boolean }>;

// Apagar as etiquetas livres de um lote (gerado por engano, a mais, ou folha perdida): só o administrador do setor.
// Fica a etiqueta que está num equipamento e a que o histórico cita (a que saiu de um equipamento na edição). Sem
// nenhuma etiqueta, o lote some também; aí a categoria volta a poder trocar o prefixo e até ser apagada. Os códigos do
// fim da sequência podem sair de novo num lote seguinte: a tela avisa para jogar fora as folhas já impressas.
export async function deleteFreeLabels(access: SectorAccess, batchId: unknown): Promise<DeleteLabelsResult> {
  const id = Number(batchId);
  if (!Number.isInteger(id) || id <= 0) return failure("NOT_FOUND", "Lote não encontrado.");
  return inTransaction(async (unit) => {
    const batch = await unit.lockBatch(id);
    // Lote de outro setor responde "não encontrado".
    if (!batch || batch.sectorId !== access.sector.id) return failure("NOT_FOUND", "Lote não encontrado.");
    const codes = await unit.deletableLabels(id);
    if (codes.length === 0) return failure("IN_USE", "Este lote não tem etiqueta livre para apagar: as que restam estão em equipamentos ou no histórico.");
    const batchDeleted = await unit.deleteLabels(id, codes);
    return ok({ deleted: codes.length, batchDeleted });
  });
}
