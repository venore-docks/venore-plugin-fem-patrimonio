import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { deleteConfirmationMatches } from "../../shared/rules/assets";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type DeleteAssetResult = OperationResult<{ assetId: string }>;

// Apagar de vez um equipamento cadastrado por engano (ou de teste): só o administrador do setor. É a exceção à regra
// "nada se apaga": some o equipamento e tudo que é dele (histórico, vínculos, conferências, chamados ligados, aceites
// do termo); a etiqueta volta a ficar livre no lote, e o número de patrimônio pode ser usado de novo. Para tirar de
// uso um equipamento que existiu, o caminho é a baixa. A tela pede que se digite o número de patrimônio, e o servidor
// confere de novo.
export async function deleteAsset(access: SectorAccess, input: { assetId: string; confirmation?: unknown }): Promise<DeleteAssetResult> {
  return inTransaction(async (unit) => {
    const asset = await unit.lockAsset(input.assetId);
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    if (!deleteConfirmationMatches(asset.assetNumber, input.confirmation)) return failure("VALIDATION", "Digite o número de patrimônio do equipamento para confirmar.");
    if (asset.labelCode) await unit.releaseLabel(asset.labelCode);
    await unit.purgeAsset(asset.id);
    return ok({ assetId: asset.id });
  });
}
