import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { AssetTicketView, TicketAsset } from "../../contracts/types";
import { getViewer } from "../../shared/access";
import { requireAssetSector } from "../../shared/asset-access";
import { lookupTickets } from "../../shared/colabora-bridge";
import { findTicketAsset, getTicketAssets, linkTicketAssets, listTicketAssets, listTicketsOfAsset } from "./service";

// Expostos no barrel para o Colabora (o formulário de abertura e a tela do chamado). A porta é o login no portal: o
// que sai de cada equipamento é só o que o identifica, e só de setor que ligou o recurso "Chamados".

export async function findTicketAssetHandler(code: unknown): Promise<OperationResult<TicketAsset>> {
  const viewer = await getViewer();
  if (!viewer.success) return viewer;
  return findTicketAsset(code);
}

export async function getTicketAssetsHandler(assetIds: unknown): Promise<TicketAsset[]> {
  const viewer = await getViewer();
  if (!viewer.success) return [];
  return getTicketAssets(assetIds);
}

/** Chamado pelo Colabora logo depois de abrir o chamado; `ticket` vem do servidor dele, não do navegador. */
export async function linkTicketAssetsHandler(input: { assetIds: unknown; ticket: { id?: unknown; number?: unknown; title?: unknown } }): Promise<OperationResult<TicketAsset[]>> {
  const viewer = await getViewer();
  if (!viewer.success) return viewer;
  return linkTicketAssets(viewer.data, input);
}

/** O Colabora só chama para um chamado que a pessoa pode ver. */
export async function listTicketAssetsHandler(ticketId: unknown): Promise<TicketAsset[]> {
  const viewer = await getViewer();
  if (!viewer.success) return [];
  return listTicketAssets(ticketId);
}

/** Chamados do equipamento, para a ficha: quem vê a ficha vê a lista; estado e link só dos que a pessoa abre no Colabora. */
export async function getAssetTicketsHandler(assetId: string): Promise<AssetTicketView[]> {
  const access = await requireAssetSector(assetId, "viewAssets");
  if (!access.success || !access.data.hasFeature("tickets")) return [];
  return listTicketsOfAsset(assetId, lookupTickets);
}
