import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { parseAssetFields, planEdit, type AssetFieldsInput } from "../../shared/rules/assets";
import { labelProblem, normalizeLabelCode } from "../../shared/rules/labels";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type EditAssetInput = { assetId: string; fields: AssetFieldsInput; labelCode?: unknown };
export type EditAssetResult = OperationResult<{ assetId: string; changes: number }>;

// Correção do cadastro. O que mudou fica no histórico, com o valor antigo e o novo. Local e situação não mudam aqui
// (têm registro próprio). A etiqueta só pode ser posta em quem está sem; nunca se troca.
export async function editAsset(access: SectorAccess, input: EditAssetInput): Promise<EditAssetResult> {
  const labelCode = normalizeLabelCode(input.labelCode) || null;

  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);

    const currentCategory = await unit.findCategory(asset.categoryId);
    const wantedId = String(input.fields.categoryId ?? "");
    // A categoria atual continua valendo mesmo desativada; para trocar, a nova precisa ser do setor e estar ativa.
    const wanted = wantedId === asset.categoryId ? currentCategory : await unit.findCategory(wantedId);
    const usable = wanted && (wanted.id === asset.categoryId || (wanted.active && wanted.sectorId === asset.sectorId)) ? wanted : null;
    const category = usable ? { id: usable.id, tracksLampHours: usable.tracksLampHours && access.hasFeature("lamp_hours") } : null;
    const fields = parseAssetFields(input.fields, { category, canSeeCosts: access.can("viewCosts"), currentPriceCents: asset.purchasePriceCents });
    if (!fields.success) return fields;
    if (fields.data.assetNumber !== asset.assetNumber && (await unit.assetNumberTaken(fields.data.assetNumber, asset.id))) {
      return failure("DUPLICATE", `O patrimônio ${fields.data.assetNumber} já está cadastrado.`);
    }

    const newLabelCode = asset.labelCode ? null : labelCode;
    if (newLabelCode) {
      const problem = labelProblem(await unit.lockLabel(newLabelCode), newLabelCode, asset.sectorId);
      if (problem) return failure("LABEL", problem);
    }

    const plan = planEdit(toAssetState(asset), fields.data, { currentCategoryName: currentCategory?.name ?? "—", newCategoryName: usable?.name ?? "—", newLabelCode });
    if (!plan.success) return plan;
    await applyPlan(unit, asset.id, plan.data, access.viewer);
    if (newLabelCode) await unit.assignLabel(newLabelCode, { type: "asset", id: asset.id });
    return ok({ assetId: asset.id, changes: plan.data.event.data.kind === "edited" ? plan.data.event.data.changes.length : 0 });
  });
}
