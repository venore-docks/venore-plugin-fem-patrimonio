import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { LabelResolution } from "../../contracts/types";
import type { Access } from "../../shared/access";
import { ok } from "../../shared/results";
import { assetDisplayName } from "../../shared/rules/assets";
import { isLabelCode, normalizeLabelCode } from "../../shared/rules/labels";
import { listUnlabeledAssetRecords } from "../../shared/stores/asset-store";
import { findLabel } from "../../shared/stores/label-store";

export type ResolveLabelResult = OperationResult<LabelResolution>;

// Para onde uma etiqueta lida (QR ou código digitado) leva. Quem não tem acesso ao módulo do alvo fica sabendo só
// que a etiqueta é de outro setor: nenhum dado do item sai daqui.
export async function resolveLabel(access: Access, rawCode: unknown): Promise<ResolveLabelResult> {
  const code = normalizeLabelCode(rawCode).slice(0, 12);
  if (!isLabelCode(code)) return ok({ kind: "not_found", code });
  const label = await findLabel(code);
  if (!label) return ok({ kind: "not_found", code });

  if (label.targetType === "asset" && label.targetId) {
    if (access.capabilities.viewAssets) return ok({ kind: "asset", code, assetId: label.targetId });
    return ok({ kind: "other_sector", code, what: "um equipamento", owner: "a TI" });
  }
  if (label.targetType) {
    return ok({ kind: "other_sector", code, what: "um material do almoxarifado", owner: "o almoxarifado e compras" });
  }

  const canRegister = access.capabilities.registerAssets;
  const unlabeled = canRegister ? await listUnlabeledAssetRecords() : [];
  return ok({
    kind: "free",
    code,
    batchId: label.batchId,
    createdAt: label.createdAt.toISOString(),
    canRegister,
    unlabeled: unlabeled.map((record) => ({ id: record.id, label: `${record.assetNumber} · ${assetDisplayName(record)} · ${record.locationName}` })),
  });
}
