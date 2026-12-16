// Barrel público do Patrimônio. Outro plugin consome SÓ daqui, por importActivePluginBarrel("patrimonio"): sem o
// Patrimônio instalado e ativo, recebe null.
//
// Quem consome é o Colabora (`shared/patrimonio-bridge.ts` de lá): ao abrir um chamado a pessoa lê a etiqueta de um
// equipamento (`findTicketAsset`), o chamado aberto é ligado a ele (`linkTicketAssets`) e a tela do chamado mostra os
// equipamentos (`listTicketAssets`). O contrato é estrutural: mudar aqui = mudar lá. O Colabora NÃO declara este
// plugin em `dependencies` (quem declara a dependência opcional é o Patrimônio): as duas declarações formam um ciclo
// que bloqueia os dois.

export { patrimonioBreadcrumbSegments } from "./breadcrumbs";
export { PATRIMONIO_PERMISSIONS } from "./shared/permissions";
export {
  findTicketAssetHandler as findTicketAsset,
  getTicketAssetsHandler as getTicketAssets,
  linkTicketAssetsHandler as linkTicketAssets,
  listTicketAssetsHandler as listTicketAssets,
} from "./features/ticket-assets/handler";
export { MAX_TICKET_ASSETS, TICKET_ASSET_READ_EVENT } from "./shared/rules/tickets";
export { TicketAssetScanner } from "./routes/ui/ticket-asset-scanner";
export type { TicketAsset } from "./contracts/types";
export type { PatrimonioPermission } from "./shared/permissions";

export type { AssetDetail, AssetEventView, AssetStatus, AssetSummary, Capabilities, LabelResolution, Person, SectorFeature, SectorInfo, StockItemDetail, StockItemSummary } from "./contracts/types";
