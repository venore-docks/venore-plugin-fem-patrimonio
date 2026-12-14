import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Access } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { failure, ok } from "../../shared/results";
import { parseAssetFields, parseInitialStatus, type AssetFieldsInput } from "../../shared/rules/assets";
import { labelProblem, normalizeLabelCode } from "../../shared/rules/labels";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type RegisterAssetInput = AssetFieldsInput & { locationId?: unknown; status?: unknown; labelCode?: unknown };
export type RegisterAssetResult = OperationResult<{ assetId: string }>;

// Cadastro de um equipamento, com ou sem etiqueta. Com etiqueta (lida no QR ou digitada), ela precisa existir e estar
// livre, e fica ligada a este equipamento para sempre.
export async function registerAsset(access: Access, input: RegisterAssetInput): Promise<RegisterAssetResult> {
  const status = parseInitialStatus(input.status);
  if (!status) return failure("VALIDATION", "Situação inválida.");
  const labelCode = normalizeLabelCode(input.labelCode) || null;

  return inTransaction(async (unit) => {
    const category = await unit.findCategory(String(input.categoryId ?? ""));
    const fields = parseAssetFields(input, { category: category?.active ? category : null, canSeeCosts: access.can(PATRIMONIO_PERMISSIONS.costsView), currentPriceCents: null });
    if (!fields.success) return fields;
    const location = await unit.findLocation(String(input.locationId ?? ""));
    if (!location || !location.active) return failure("VALIDATION", "Escolha o local.");
    if (await unit.assetNumberTaken(fields.data.assetNumber, null)) return failure("DUPLICATE", `O patrimônio ${fields.data.assetNumber} já está cadastrado.`);
    if (labelCode) {
      const problem = labelProblem(await unit.lockLabel(labelCode), labelCode);
      if (problem) return failure("LABEL", problem);
    }

    const asset = await unit.insertAsset({ ...fields.data, locationId: location.id, status, labelCode });
    if (labelCode) await unit.assignLabel(labelCode, { type: "asset", id: asset.id });
    await unit.insertEvent({ assetId: asset.id, type: "registered", data: { kind: "registered", labelCode, locationName: location.name, status }, laborCents: null, actor: access.viewer });
    return ok({ assetId: asset.id });
  });
}
