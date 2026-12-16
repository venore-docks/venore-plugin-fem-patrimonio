import "server-only";
import { requireSector } from "../../shared/access";
import { findPortalPerson } from "../../shared/people";
import { parseCents } from "../../shared/rules/money";
import { registerAsset, type RegisterAssetResult } from "./service";

export type RegisterAssetForm = {
  /** Endereço do setor em que o equipamento entra. */
  sector?: unknown;
  assetNumber?: unknown;
  legacyTag?: unknown;
  categoryId?: unknown;
  brand?: unknown;
  model?: unknown;
  serial?: unknown;
  custodianName?: unknown;
  /** E-mail da conta do responsável (vazio = sem pessoa responsável). */
  responsibleEmail?: unknown;
  teamId?: unknown;
  /** Campos a mais da categoria, por chave. */
  customValues?: unknown;
  purchaseSupplierId?: unknown;
  invoiceNumber?: unknown;
  acquiredOn?: unknown;
  /** Como a pessoa digitou ("1.234,56"). */
  purchasePrice?: unknown;
  warrantyUntil?: unknown;
  lampHours?: unknown;
  lampLifeHours?: unknown;
  notes?: unknown;
  locationId?: unknown;
  status?: unknown;
  labelCode?: unknown;
};

export async function registerAssetHandler(input: RegisterAssetForm): Promise<RegisterAssetResult> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "registerAssets");
  if (!access.success) return access;
  const { purchasePrice, ...rest } = input;
  return registerAsset(access.data, { ...rest, purchasePriceCents: parseCents(purchasePrice) }, findPortalPerson);
}
