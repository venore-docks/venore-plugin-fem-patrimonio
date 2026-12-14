import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Access } from "../../shared/access";
import { applyPlan } from "../../shared/apply-plan";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { failure, ok } from "../../shared/results";
import { parseAssetFields, planEdit, type AssetFieldsInput } from "../../shared/rules/assets";
import { labelProblem, normalizeLabelCode } from "../../shared/rules/labels";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { toAssetState } from "../../shared/views";

export type EditAssetInput = { assetId: string; fields: AssetFieldsInput; labelCode?: unknown };
export type EditAssetResult = OperationResult<{ assetId: string; changes: number }>;

// Correção do cadastro. O que mudou fica no histórico, com o valor antigo e o novo. Local e situação não mudam aqui
// (têm registro próprio). A etiqueta só pode ser posta em quem está sem; nunca se troca.
export async function editAsset(access: Access, input: EditAssetInput): Promise<EditAssetResult> {
  const labelCode = normalizeLabelCode(input.labelCode) || null;

  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    if (!asset) return failure("NOT_FOUND", "Equipamento não encontrado.");

    const currentCategory = await unit.findCategory(asset.categoryId);
    const wantedId = String(input.fields.categoryId ?? "");
    // A categoria atual continua valendo mesmo desativada; para trocar, a nova precisa estar ativa.
    const wanted = wantedId === asset.categoryId ? currentCategory : await unit.findCategory(wantedId);
    const category = wanted && (wanted.id === asset.categoryId || wanted.active) ? wanted : null;
    const fields = parseAssetFields(input.fields, { category, canSeeCosts: access.can(PATRIMONIO_PERMISSIONS.costsView), currentPriceCents: asset.purchasePriceCents });
    if (!fields.success) return fields;
    if (fields.data.assetNumber !== asset.assetNumber && (await unit.assetNumberTaken(fields.data.assetNumber, asset.id))) {
      return failure("DUPLICATE", `O patrimônio ${fields.data.assetNumber} já está cadastrado.`);
    }

    const newLabelCode = asset.labelCode ? null : labelCode;
    if (newLabelCode) {
      const problem = labelProblem(await unit.lockLabel(newLabelCode), newLabelCode);
      if (problem) return failure("LABEL", problem);
    }

    const plan = planEdit(toAssetState(asset), fields.data, { currentCategoryName: currentCategory?.name ?? "—", newCategoryName: category?.name ?? "—", newLabelCode });
    if (!plan.success) return plan;
    await applyPlan(unit, asset.id, plan.data, access.viewer);
    if (newLabelCode) await unit.assignLabel(newLabelCode, { type: "asset", id: asset.id });
    return ok({ assetId: asset.id, changes: plan.data.event.data.kind === "edited" ? plan.data.event.data.changes.length : 0 });
  });
}
