import { ACTIVE_STATUSES, RETIRED, STATUS_LABEL, type AssetStatus } from "../contracts/types";
import { labelPath } from "./rules/labels";

// Endereços do plugin. Puro: servidor e navegador. Tudo que é de um setor fica em /patrimonio/<setor>/...

/** Entrada: os setores em que a pessoa atua (com um setor só, vai direto para ele). */
export const HOME = "/patrimonio";
export const ADMIN = "/admin/patrimonio";

const enc = encodeURIComponent;

export const sectorHref = (sector: string) => `${HOME}/${enc(sector)}`;
export const readHref = (sector: string) => `${sectorHref(sector)}/ler`;
export const assetsHref = (sector: string) => `${sectorHref(sector)}/equipamentos`;
export const newAssetHref = (sector: string, labelCode?: string | null) => `${assetsHref(sector)}/novo${labelCode ? `?etiqueta=${enc(labelCode)}` : ""}`;
export const inventoriesHref = (sector: string) => `${sectorHref(sector)}/conferencia`;
export const inventoryHref = (sector: string, inventoryId: string) => `${inventoriesHref(sector)}/${enc(inventoryId)}`;
export const importAssetsHref = (sector: string) => `${assetsHref(sector)}/importar`;
export const assetHref = (sector: string, assetId: string) => `${assetsHref(sector)}/${enc(assetId)}`;
export const interventionHref = (sector: string, assetId: string) => `${assetHref(sector, assetId)}/intervencao`;
export const editAssetHref = (sector: string, assetId: string) => `${assetHref(sector, assetId)}/editar`;
export const stockHref = (sector: string) => `${sectorHref(sector)}/estoque`;
export const newStockItemHref = (sector: string) => `${stockHref(sector)}/novo`;
export const stockItemHref = (sector: string, itemId: string) => `${stockHref(sector)}/${enc(itemId)}`;
export const editStockItemHref = (sector: string, itemId: string) => `${stockItemHref(sector, itemId)}/editar`;
export const labelsHref = (sector: string) => `${sectorHref(sector)}/etiquetas`;
export const batchHref = (sector: string, batchId: number) => `${labelsHref(sector)}/${batchId}`;
/** Folha de impressão: fora da casca do portal (/ext), para o papel sair só com as etiquetas. O lote diz o setor. */
export const batchPrintHref = (batchId: number) => `/ext/patrimonio/etiquetas/${batchId}`;
/** Folha com a etiqueta de um equipamento só (reimpressão), também fora da casca do portal. */
export const assetLabelPrintHref = (assetId: string) => `/ext/patrimonio/etiqueta/${enc(assetId)}`;
export const reportHref = (sector: string) => `${sectorHref(sector)}/relatorios`;
export const manageHref = (sector: string) => `${sectorHref(sector)}/gestao`;
/** Locais da instituição (uma lista para todos os setores). "locais" não pode ser endereço de setor. */
export const placesHref = `${HOME}/locais`;
/** Endereços sob /patrimonio que não são setores (features/manage-sectors não os usa como slug). */
/** Equipes da instituição (quem responde junto por equipamentos). */
export const teamsHref = `${HOME}/equipes`;
/** Os equipamentos sob a responsabilidade de quem está logado (permissão `patrimonio.meus-equipamentos`). */
export const myAssetsHref = `${HOME}/meus`;
/** Fornecedores e assistências da instituição. */
export const suppliersHref = `${HOME}/fornecedores`;
export const RESERVED_SECTOR_SLUGS: readonly string[] = ["locais", "meus", "equipes", "fornecedores"];
/** O endereço que vai no QR. Não tem setor: a etiqueta sabe de que setor é. */
export const labelHref = (code: string) => labelPath(code);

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

export type AssetFilter = { key: string; label: string; status: AssetStatus | null; attention: boolean; loaned: boolean };

export const ASSET_FILTERS: AssetFilter[] = [
  { key: "todos", label: "Todos", status: null, attention: false, loaned: false },
  { key: "atencao", label: "Pedem atenção", status: null, attention: true, loaned: false },
  { key: "emprestados", label: "Emprestados", status: null, attention: false, loaned: true },
  ...ACTIVE_STATUSES.map((status) => ({ key: STATUS_SLUG[status], label: STATUS_LABEL[status], status, attention: false, loaned: false })),
  { key: STATUS_SLUG[RETIRED], label: "Baixados", status: RETIRED, attention: false, loaned: false },
];

export function parseAssetFilter(value: string | undefined): AssetFilter {
  return ASSET_FILTERS.find((filter) => filter.key === value) ?? ASSET_FILTERS[0];
}

/** Períodos do relatório do setor, em dias (?dias=). */
export const REPORT_PERIODS = [30, 90, 365] as const;
