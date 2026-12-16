import { LEGACY_TAG_MAX, QR_PATH, normalizeLabelCode } from "./labels";
import { cleanText } from "./text";

// Equipamento num chamado do Colabora. Puro.

/** Evento que o botão de leitura dispara na janela, com o texto lido em `detail` (a página do Colabora escuta). */
export const TICKET_ASSET_READ_EVENT = "patrimonio:ticket-asset-read";

/** Quantos equipamentos cabem num chamado. */
export const MAX_TICKET_ASSETS = 5;

export const TICKET_ASSET_NOT_FOUND = "Não encontramos um equipamento com este código. Confira a etiqueta ou descreva o equipamento no texto do chamado.";
export const TICKET_ASSET_NOT_OPEN = "Este equipamento é de um setor que não recebe chamados pela etiqueta. Descreva o equipamento no texto do chamado.";

/** Por que um equipamento achado não pode entrar em chamado (o texto diz o que fazer, sem revelar mais que o setor). */
export type TicketBlock = "feature_off" | "sector_inactive" | "retired";

export function ticketBlockMessage(block: TicketBlock, sectorName: string): string {
  if (block === "retired") return "Este equipamento foi baixado e não pode entrar em chamado. Descreva o equipamento no texto do chamado.";
  if (block === "sector_inactive") return `O setor ${sectorName} está desativado no Patrimônio e não recebe chamados pela etiqueta. Descreva o equipamento no texto do chamado.`;
  return `O setor ${sectorName} ainda não liberou o equipamento em chamados (administrador do setor: ligue "Chamados (Colabora)" em /admin/patrimonio). Descreva o equipamento no texto do chamado.`;
}

/**
 * O que a pessoa leu ou digitou, pronto para procurar: o QR traz o endereço inteiro (<portal>/q/<código>), a etiqueta
 * antiga e o número de patrimônio vêm como estão. Devolve o código em maiúsculas, só letras e números.
 */
export function ticketAssetCode(raw: unknown): string {
  const text = String(raw ?? "").trim();
  const marker = `${QR_PATH}/`;
  const at = text.lastIndexOf(marker);
  const tail = at >= 0 ? text.slice(at + marker.length).split(/[/?#]/)[0] : text;
  return normalizeLabelCode(tail).slice(0, LEGACY_TAG_MAX);
}

export type TicketRef = { id: number; number: string; title: string };

/** O chamado como o Colabora o entrega, conferido: id inteiro positivo, número e título em texto curto. */
export function parseTicketRef(input: { id?: unknown; number?: unknown; title?: unknown } | null | undefined): TicketRef | null {
  const id = Number(input?.id);
  const number = cleanText(input?.number, 30);
  if (!Number.isInteger(id) || id <= 0 || !number) return null;
  return { id, number, title: cleanText(input?.title, 200) };
}

/** Ids de equipamentos sem repetição, no limite de um chamado. */
export function ticketAssetIds(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64))].slice(0, MAX_TICKET_ASSETS);
}
