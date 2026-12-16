import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { inTransaction, type RecordKind } from "../../shared/stores/unit-of-work";

export type { RecordKind };
export type DeleteRecordResult = OperationResult<{ id: string }>;

// "a": feminino; "o": masculino. Monta "Esta categoria já foi usada" / "Este local já foi usado".
const NAME: Record<RecordKind, { noun: string; g: "a" | "o"; notFound: string }> = {
  category: { noun: "categoria", g: "a", notFound: "Categoria não encontrada." },
  unit: { noun: "unidade", g: "a", notFound: "Unidade não encontrada." },
  area: { noun: "bloco", g: "o", notFound: "Bloco não encontrado." },
  location: { noun: "local", g: "o", notFound: "Local não encontrado." },
  supplier: { noun: "fornecedor", g: "o", notFound: "Fornecedor não encontrado." },
};

export function inUseMessage(kind: RecordKind, usage: string): string {
  const { noun, g } = NAME[kind];
  const pronoun = g === "a" ? "a" : "o";
  return `Est${g === "a" ? "a" : "e"} ${noun} já foi usad${g} (${usage}) e não pode ser apagad${g}. Desative-${pronoun} para tirá-l${pronoun} das escolhas.`;
}

// Apagar um cadastro de apoio (categoria, unidade, bloco, local, fornecedor) criado por engano. Só o que NUNCA foi
// usado: nenhum equipamento, item de estoque, lote de etiquetas, conferência, mescla ou registro do histórico aponta
// para ele. O que já foi usado se desativa, para o histórico continuar dizendo onde e com o quê.
export async function deleteRecord(kind: RecordKind, id: string, sector?: SectorAccess): Promise<DeleteRecordResult> {
  return inTransaction(async (unit) => {
    const found = await unit.lockRecord(kind, id);
    // Categoria é de um setor: a de outro setor responde "não encontrada".
    if (!found || (kind === "category" && found.sectorId !== sector?.sector.id)) return failure("NOT_FOUND", NAME[kind].notFound);
    const usage = await unit.recordUsage(kind, id);
    if (usage) return failure("IN_USE", inUseMessage(kind, usage));
    await unit.deleteRecord(kind, id);
    return ok({ id });
  });
}
