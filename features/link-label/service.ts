import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { labelProblem, normalizeLabelCode } from "../../shared/rules/labels";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type LinkLabelResult = OperationResult<{ assetId: string }>;

// Etiqueta livre num equipamento que já estava cadastrado sem etiqueta. Fica no histórico como correção do cadastro.
export async function linkLabel(access: SectorAccess, input: { assetId: string; labelCode: unknown }): Promise<LinkLabelResult> {
  const code = normalizeLabelCode(input.labelCode);
  if (!code) return failure("VALIDATION", "Informe o código da etiqueta.");

  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    if (asset.labelCode) return failure("LABEL", "Este equipamento já tem etiqueta. A etiqueta não se troca.");
    const problem = labelProblem(await unit.lockLabel(code), code, asset.sectorId, asset.categoryId);
    if (problem) return failure("LABEL", problem);

    await applyPlan(unit, asset.id, { patch: { labelCode: code }, event: { type: "edited", laborCents: null, data: { kind: "edited", changes: [{ field: "labelCode", from: null, to: code }] } } }, access.viewer);
    await unit.assignLabel(code, { type: "asset", id: asset.id });
    return ok({ assetId: asset.id });
  });
}
