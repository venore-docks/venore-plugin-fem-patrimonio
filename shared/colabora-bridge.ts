import "server-only";
import { cache } from "react";
import { importActivePluginBarrel } from "@venore/plugin-sdk";

// Plugin Colabora (chamados): dependência OPCIONAL (manifest.ts). O barrel dele só carrega quando está instalado e
// ativo; sem ele, null, e a seção "Chamados" da ficha mostra só o que o Patrimônio guardou. Os tipos abaixo são o
// contrato ESTRUTURAL com o `index.ts` do Colabora (os dois plugins não importam um do outro). Mudar lá = mudar aqui.

type ColaboraTicket = { id: number; number: string; title: string; state: { label: string; closed: boolean } };

type ColaboraBarrel = {
  /** Só os chamados que QUEM ESTÁ VENDO pode abrir; null quando o Zammad não respondeu. */
  getPlannerTickets?: (ticketIds: number[]) => Promise<ColaboraTicket[] | null>;
  /** `${PORTAL_TICKET_BASE}/<id>` leva ao chamado. */
  PORTAL_TICKET_BASE?: string;
};

export const loadColabora = cache(() => importActivePluginBarrel<ColaboraBarrel>("colabora"));

/** Estado atual e endereço dos chamados que a pessoa pode abrir no Colabora. Sem Colabora ou sem resposta: vazio. */
export async function lookupTickets(ticketIds: number[]): Promise<Map<number, { stateLabel: string; closed: boolean; href: string }>> {
  const found = new Map<number, { stateLabel: string; closed: boolean; href: string }>();
  try {
    const colabora = await loadColabora();
    if (!colabora?.getPlannerTickets || !colabora.PORTAL_TICKET_BASE) return found;
    const tickets = await colabora.getPlannerTickets(ticketIds);
    for (const ticket of tickets ?? []) found.set(ticket.id, { stateLabel: ticket.state.label, closed: ticket.state.closed, href: `${colabora.PORTAL_TICKET_BASE}/${ticket.id}` });
  } catch {
    // O Colabora fora do ar não derruba a ficha do equipamento.
  }
  return found;
}
