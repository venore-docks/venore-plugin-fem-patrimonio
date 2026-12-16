import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { parseAssetFields, parseInitialStatus, type AssetFieldsInput } from "../../shared/rules/assets";
import { labelProblem, normalizeLabelCode } from "../../shared/rules/labels";
import type { FindPerson } from "../../shared/people";
import { noPersonLookup, resolveResponsible } from "../../shared/responsible";
import { normalizeCustomDefs } from "../../shared/rules/custom-fields";
import { inTransaction } from "../../shared/stores/unit-of-work";
import { resolveSupplier } from "../../shared/supplier";

export type RegisterAssetInput = AssetFieldsInput & { locationId?: unknown; status?: unknown; labelCode?: unknown };
export type RegisterAssetResult = OperationResult<{ assetId: string }>;

/** O equipamento que já tem a etiqueta antiga pode ser de outro setor: a mensagem não diz qual. */
export function legacyTagTaken(tag: string): string {
  return `A etiqueta patrimonial ${tag} já está em outro equipamento.`;
}

// Cadastro de um equipamento no setor, com ou sem etiqueta. Com etiqueta (lida no QR ou digitada), ela precisa
// existir, ser de um lote do setor e estar livre, e fica ligada a este equipamento para sempre.
export async function registerAsset(access: SectorAccess, input: RegisterAssetInput, findPerson: FindPerson = noPersonLookup, now: Date = new Date()): Promise<RegisterAssetResult> {
  const status = parseInitialStatus(input.status);
  if (!status) return failure("VALIDATION", "Situação inválida.");
  const labelCode = normalizeLabelCode(input.labelCode) || null;
  const sectorId = access.sector.id;

  return inTransaction(async (unit) => {
    const found = await unit.findCategory(String(input.categoryId ?? ""));
    const category = found && found.sectorId === sectorId && found.active ? { id: found.id, tracksLampHours: found.tracksLampHours && access.hasFeature("lamp_hours") } : null;
    const responsible = await resolveResponsible(unit, input, findPerson);
    if (!responsible.success) return responsible;
    const purchaseSupplier = await resolveSupplier(unit, input.purchaseSupplierId);
    if (!purchaseSupplier.success) return purchaseSupplier;
    const fields = parseAssetFields(input, {
      purchaseSupplier: purchaseSupplier.data,
      category,
      canSeeCosts: access.can("viewCosts"),
      currentPriceCents: null,
      customFields: category && found ? normalizeCustomDefs(found.customFields) : [],
      responsible: responsible.data.person,
      team: responsible.data.team,
    });
    if (!fields.success) return fields;
    const location = await unit.findLocation(String(input.locationId ?? ""));
    if (!location || !location.active) return failure("VALIDATION", "Escolha o local.");
    if (await unit.assetNumberTaken(fields.data.assetNumber, null)) return failure("DUPLICATE", `O patrimônio ${fields.data.assetNumber} já está cadastrado.`);
    if (fields.data.legacyTag && (await unit.legacyTagTaken(fields.data.legacyTag, null))) return failure("DUPLICATE", legacyTagTaken(fields.data.legacyTag));
    if (labelCode) {
      const problem = labelProblem(await unit.lockLabel(labelCode), labelCode, sectorId, fields.data.categoryId);
      if (problem) return failure("LABEL", problem);
    }

    const hasResponsible = Boolean(fields.data.responsibleEmail || fields.data.teamId);
    const asset = await unit.insertAsset({ ...fields.data, sectorId, locationId: location.id, status, labelCode, responsibleSince: hasResponsible ? now : null });
    if (labelCode) await unit.assignLabel(labelCode, { type: "asset", id: asset.id });
    await unit.insertEvent({ assetId: asset.id, type: "registered", data: { kind: "registered", labelCode, locationName: (await unit.findLocationLabel(location.id)) ?? location.name, status }, laborCents: null, actor: access.viewer });
    return ok({ assetId: asset.id });
  });
}
