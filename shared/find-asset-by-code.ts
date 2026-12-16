import "server-only";
import { isLabelCode } from "./rules/labels";
import { ticketAssetCode } from "./rules/tickets";
import { findAssetByLegacyTag, findAssetByNumber } from "./stores/asset-store";
import { findLabel } from "./stores/label-store";

/**
 * O equipamento de um código lido ou digitado: etiqueta QR (o endereço inteiro ou só o código), etiqueta patrimonial
 * antiga ou número de patrimônio, nesta ordem. Não confere setor nem acesso: quem chama decide o que mostrar.
 */
export async function findAssetIdByCode(raw: unknown): Promise<{ code: string; assetId: string | null }> {
  const code = ticketAssetCode(raw);
  if (!code) return { code, assetId: null };
  // O número de patrimônio é guardado como foi digitado (com hífen, ponto, barra): procura também pelo texto inteiro.
  const typed = String(raw ?? "").trim().toUpperCase().slice(0, 40);
  if (isLabelCode(code)) {
    const label = await findLabel(code);
    if (label?.targetType === "asset" && label.targetId) return { code, assetId: label.targetId };
  }
  const found = (await findAssetByLegacyTag(code)) ?? (await findAssetByNumber(typed)) ?? (typed === code ? null : await findAssetByNumber(code));
  return { code, assetId: found?.id ?? null };
}
