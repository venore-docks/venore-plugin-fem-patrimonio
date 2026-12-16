import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { RETIRED, type AssetTicketView, type Person, type TicketAsset } from "../../contracts/types";
import { normalizeFeatures } from "../../shared/features";
import { assetHref } from "../../shared/links";
import { failure, ok } from "../../shared/results";
import { assetDisplayName } from "../../shared/rules/assets";
import { findAssetIdByCode } from "../../shared/find-asset-by-code";
import { TICKET_ASSET_NOT_FOUND, parseTicketRef, ticketAssetIds, ticketBlockMessage, type TicketBlock } from "../../shared/rules/tickets";
import { findAssetRecord } from "../../shared/stores/asset-store";
import { findSector } from "../../shared/stores/sector-store";
import { listAssetTickets, listTicketLinks } from "../../shared/stores/ticket-store";
import { inTransaction } from "../../shared/stores/unit-of-work";

// Equipamento num chamado do Colabora. Quem abre o chamado quase nunca atua no setor do equipamento: por isso a
// porta aqui não é o vínculo com o setor, e sim o recurso "Chamados" que o SETOR liga. De um equipamento desses sai
// só o que identifica o bem (número, nome, local, setor): nunca valores, responsável ou histórico.

/** O equipamento como aparece num chamado, ou null se ele não pode aparecer (setor sem o recurso, inativo ou baixado). */
async function ticketAsset(assetId: string): Promise<{ asset: TicketAsset | null; exists: boolean; message?: string }> {
  const record = await findAssetRecord(assetId);
  if (!record) return { asset: null, exists: false };
  const sector = await findSector(record.sectorId);
  const block: TicketBlock | null = !sector || !normalizeFeatures(sector.features).includes("tickets") ? "feature_off" : !sector.active ? "sector_inactive" : record.status === RETIRED ? "retired" : null;
  if (!sector || block) return { asset: null, exists: true, message: ticketBlockMessage(block ?? "feature_off", sector?.name ?? "do equipamento") };
  return {
    exists: true,
    asset: { id: record.id, assetNumber: record.assetNumber, name: assetDisplayName(record), locationName: record.locationName, sectorName: sector.name, href: assetHref(sector.slug, record.id) },
  };
}

/** Acha o equipamento pelo que a pessoa leu ou digitou: etiqueta QR, etiqueta patrimonial antiga ou número de patrimônio. */
export async function findTicketAsset(rawCode: unknown): Promise<OperationResult<TicketAsset>> {
  const { code, assetId } = await findAssetIdByCode(rawCode);
  if (!code) return failure("VALIDATION", "Leia a etiqueta ou digite o código do equipamento.");
  if (!assetId) return failure("NOT_FOUND", TICKET_ASSET_NOT_FOUND);
  const found = await ticketAsset(assetId);
  if (!found.asset) return failure(found.exists ? "NOT_OPEN" : "NOT_FOUND", found.exists ? (found.message ?? TICKET_ASSET_NOT_FOUND) : TICKET_ASSET_NOT_FOUND);
  return ok(found.asset);
}

/** Os equipamentos destes ids que podem aparecer num chamado (o Colabora confere antes de abrir o chamado). */
export async function getTicketAssets(assetIds: unknown): Promise<TicketAsset[]> {
  const found = await Promise.all(ticketAssetIds(assetIds).map((id) => ticketAsset(id)));
  return found.flatMap((item) => (item.asset ? [item.asset] : []));
}

/**
 * Liga os equipamentos ao chamado que acabou de ser aberto. Fica de fora, sem erro, o equipamento que não pode
 * aparecer em chamado (o chamado já existe: nada aqui o desfaz). Devolve os que entraram.
 */
export async function linkTicketAssets(opener: Person, input: { assetIds: unknown; ticket: { id?: unknown; number?: unknown; title?: unknown } }): Promise<OperationResult<TicketAsset[]>> {
  const ticket = parseTicketRef(input.ticket);
  if (!ticket) return failure("VALIDATION", "Chamado inválido.");
  const found = await Promise.all(ticketAssetIds(input.assetIds).map((id) => ticketAsset(id)));
  const linked = found.flatMap((item) => (item.asset ? [item.asset] : []));
  if (linked.length === 0) return ok([]);
  return inTransaction(async (unit) => {
    for (const asset of linked) await unit.insertAssetTicket({ assetId: asset.id, ticketId: ticket.id, ticketNumber: ticket.number, ticketTitle: ticket.title, opener });
    return ok(linked);
  });
}

/** Equipamentos citados num chamado (para a tela do chamado, no Colabora, que já conferiu quem pode vê-lo). */
export async function listTicketAssets(ticketId: unknown): Promise<TicketAsset[]> {
  const id = Number(ticketId);
  if (!Number.isInteger(id) || id <= 0) return [];
  const found = await Promise.all((await listTicketLinks(id)).map((link) => ticketAsset(link.assetId)));
  return found.flatMap((item) => (item.asset ? [item.asset] : []));
}

/** O que o Colabora diz de um chamado para QUEM ESTÁ VENDO (só os que a pessoa pode abrir lá). */
export type TicketLookup = (ticketIds: number[]) => Promise<Map<number, { stateLabel: string; closed: boolean; href: string }>>;

/** Chamados em que o equipamento foi citado, para a ficha. O setor do equipamento já foi conferido por quem chama. */
export async function listTicketsOfAsset(assetId: string, lookup: TicketLookup): Promise<AssetTicketView[]> {
  const links = await listAssetTickets(assetId);
  if (links.length === 0) return [];
  const live = await lookup(links.map((link) => link.ticketId));
  return links.map((link) => {
    const now = live.get(link.ticketId);
    return {
      ticketId: link.ticketId,
      number: link.ticketNumber,
      title: link.ticketTitle,
      openedByName: link.openedByName,
      openedAt: link.createdAt.toISOString(),
      stateLabel: now?.stateLabel ?? null,
      closed: now?.closed ?? null,
      href: now?.href ?? null,
    };
  });
}
