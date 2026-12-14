import { ACTIVE_STATUSES, RETIRED, STATUS_LABEL, type AssetStatus } from "../contracts/types";
import { labelPath } from "./rules/labels";

// Endereços do plugin. Puro: servidor e navegador.

export const HOME = "/patrimonio";
export const READ = "/patrimonio/ler";
export const ASSETS = "/patrimonio/equipamentos";
export const NEW_ASSET = "/patrimonio/equipamentos/novo";
export const LABELS = "/patrimonio/etiquetas";
export const ADMIN = "/admin/patrimonio";

export const assetHref = (assetId: string) => `${ASSETS}/${assetId}`;
export const interventionHref = (assetId: string) => `${ASSETS}/${assetId}/intervencao`;
export const editAssetHref = (assetId: string) => `${ASSETS}/${assetId}/editar`;
export const batchHref = (batchId: number) => `${LABELS}/${batchId}`;
/** Folha de impressão: fora da casca do portal (/ext), para o papel sair só com as etiquetas. */
export const batchPrintHref = (batchId: number) => `/ext/patrimonio/etiquetas/${batchId}`;
export const labelHref = (code: string) => labelPath(code);
export const newAssetWithLabelHref = (code: string) => `${NEW_ASSET}?etiqueta=${encodeURIComponent(code)}`;

/** Mesmo caminho com a consulta trocada (valores vazios saem). */
export function withQuery(path: string, query: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

// Filtro da lista de equipamentos (?filtro=). "todos" não inclui os baixados.
const STATUS_SLUG: Record<AssetStatus, string> = {
  in_use: "em-uso",
  maintenance: "em-manutencao",
  waiting_part: "aguardando-peca",
  out_of_use: "fora-de-uso",
  retired: "baixados",
};

export type AssetFilter = { key: string; label: string; status: AssetStatus | null; attention: boolean };

export const ASSET_FILTERS: AssetFilter[] = [
  { key: "todos", label: "Todos", status: null, attention: false },
  { key: "atencao", label: "Pedem atenção", status: null, attention: true },
  ...ACTIVE_STATUSES.map((status) => ({ key: STATUS_SLUG[status], label: STATUS_LABEL[status], status, attention: false })),
  { key: STATUS_SLUG[RETIRED], label: "Baixados", status: RETIRED, attention: false },
];

export function parseAssetFilter(value: string | undefined): AssetFilter {
  return ASSET_FILTERS.find((filter) => filter.key === value) ?? ASSET_FILTERS[0];
}
