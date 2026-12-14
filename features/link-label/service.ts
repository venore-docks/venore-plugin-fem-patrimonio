import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Access } from "../../shared/access";
import { applyPlan } from "../../shared/apply-plan";
import { failure, ok } from "../../shared/results";
import { labelProblem, normalizeLabelCode } from "../../shared/rules/labels";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type LinkLabelResult = OperationResult<{ assetId: string }>;

// Etiqueta livre num equipamento que já estava cadastrado sem etiqueta. Fica no histórico como correção do cadastro.
export async function linkLabel(access: Access, input: { assetId: string; labelCode: unknown }): Promise<LinkLabelResult> {
  const code = normalizeLabelCode(input.labelCode);
  if (!code) return failure("VALIDATION", "Informe o código da etiqueta.");

  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    if (!asset) return failure("NOT_FOUND", "Equipamento não encontrado.");
    if (asset.labelCode) return failure("LABEL", "Este equipamento já tem etiqueta. A etiqueta não se troca.");
    const problem = labelProblem(await unit.lockLabel(code), code);
    if (problem) return failure("LABEL", problem);

    await applyPlan(unit, asset.id, { patch: { labelCode: code }, event: { type: "edited", laborCents: null, data: { kind: "edited", changes: [{ field: "labelCode", from: null, to: code }] } } }, access.viewer);
    await unit.assignLabel(code, { type: "asset", id: asset.id });
    return ok({ assetId: asset.id });
  });
}
