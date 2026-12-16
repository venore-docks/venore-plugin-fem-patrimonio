import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { applyPlan } from "../../shared/apply-plan";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { parseAssetFields, planEdit, type AssetFieldsInput } from "../../shared/rules/assets";
import { formatLabelCode, labelProblem, normalizeLabelCode } from "../../shared/rules/labels";
import type { FindPerson } from "../../shared/people";
import { noPersonLookup, resolveResponsible } from "../../shared/responsible";
import { normalizeCustomDefs } from "../../shared/rules/custom-fields";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { resolveSupplier, supplierName } from "../../shared/supplier";
import { legacyTagTaken } from "../register-asset/service";
import { toAssetState } from "../../shared/views";

export type EditAssetInput = { assetId: string; fields: AssetFieldsInput; labelCode?: unknown };
export type EditAssetResult = OperationResult<{ assetId: string; changes: number }>;

// Correção do cadastro. O que mudou fica no histórico, com o valor antigo e o novo. Local e situação não mudam aqui
// (têm registro próprio). Número de patrimônio e etiqueta também se corrigem: a etiqueta trocada precisa ser uma livre
// do setor; a antiga volta a ficar livre e o histórico guarda de qual para qual.
export async function editAsset(access: SectorAccess, input: EditAssetInput, findPerson: FindPerson = noPersonLookup, now: Date = new Date()): Promise<EditAssetResult> {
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
    const responsible = await resolveResponsible(unit, input.fields, findPerson, { email: asset.responsibleEmail, name: asset.responsibleName, teamId: asset.teamId });
    if (!responsible.success) return responsible;
    const currentDefs = normalizeCustomDefs(currentCategory?.customFields);
    const newDefs = usable ? normalizeCustomDefs(usable.customFields) : [];
    const purchaseSupplier = await resolveSupplier(unit, input.fields.purchaseSupplierId, asset.purchaseSupplierId);
    if (!purchaseSupplier.success) return purchaseSupplier;
    const fields = parseAssetFields(input.fields, {
      purchaseSupplier: purchaseSupplier.data,
      category,
      canSeeCosts: access.can("viewCosts"),
      currentPriceCents: asset.purchasePriceCents,
      customFields: newDefs,
      currentCustomValues: toAssetState(asset).customValues,
      responsible: responsible.data.person,
      team: responsible.data.team,
    });
    if (!fields.success) return fields;
    if (fields.data.assetNumber !== asset.assetNumber && (await unit.assetNumberTaken(fields.data.assetNumber, asset.id))) {
      return failure("DUPLICATE", `O patrimônio ${fields.data.assetNumber} já está cadastrado.`);
    }
    if (fields.data.legacyTag && fields.data.legacyTag !== asset.legacyTag && (await unit.legacyTagTaken(fields.data.legacyTag, asset.id))) {
      return failure("DUPLICATE", legacyTagTaken(fields.data.legacyTag));
    }

    const newLabelCode = labelCode && labelCode !== asset.labelCode ? labelCode : null;
    const categoryChanged = fields.data.categoryId !== asset.categoryId;
    if (newLabelCode || (categoryChanged && asset.labelCode)) {
      // Trava as etiquetas em ordem de código (a mesma ordem em qualquer correção).
      const locked = new Map<string, Awaited<ReturnType<typeof unit.lockLabel>>>();
      for (const code of [asset.labelCode, newLabelCode].filter((code): code is string => Boolean(code)).sort()) locked.set(code, await unit.lockLabel(code));
      if (newLabelCode) {
        const problem = labelProblem(locked.get(newLabelCode) ?? null, newLabelCode, asset.sectorId, fields.data.categoryId);
        if (problem) return failure("LABEL", problem);
      } else {
        // A categoria mudou e a etiqueta ficou: o código dela diz a categoria antiga.
        const kept = asset.labelCode ? locked.get(asset.labelCode) : null;
        if (kept?.categoryId && kept.categoryId !== fields.data.categoryId) {
          return failure("LABEL", `A etiqueta ${formatLabelCode(asset.labelCode)} é da categoria ${kept.categoryName ?? "anterior"}. Para mudar a categoria, troque também a etiqueta.`);
        }
      }
    }

    const currentTeam = asset.teamId ? await unit.findTeam(asset.teamId) : null;
    const plan = planEdit(toAssetState(asset), fields.data, {
      currentCategoryName: currentCategory?.name ?? "—",
      newCategoryName: usable?.name ?? "—",
      newLabelCode,
      currentTeamName: currentTeam?.name ?? null,
      newTeamName: responsible.data.team?.name ?? null,
      currentSupplierName: await supplierName(unit, asset.purchaseSupplierId),
      newSupplierName: purchaseSupplier.data?.name ?? null,
      customFields: [...newDefs, ...currentDefs.filter((field) => !newDefs.some((item) => item.key === field.key))],
    });
    if (!plan.success) return plan;
    const responsibleChanged = (asset.responsibleEmail ?? null) !== fields.data.responsibleEmail || (asset.teamId ?? null) !== fields.data.teamId;
    await applyPlan(unit, asset.id, responsibleChanged ? { ...plan.data, patch: { ...plan.data.patch, responsibleSince: now } } : plan.data, access.viewer);
    if (newLabelCode && asset.labelCode) await unit.releaseLabel(asset.labelCode);
    if (newLabelCode) await unit.assignLabel(newLabelCode, { type: "asset", id: asset.id });
    return ok({ assetId: asset.id, changes: plan.data.event.data.kind === "edited" ? plan.data.event.data.changes.length : 0 });
  });
}
