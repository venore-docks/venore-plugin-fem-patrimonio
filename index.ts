// Barrel público do Patrimônio. Outro plugin consome SÓ daqui, por importActivePluginBarrel("patrimonio"): sem o
// Patrimônio instalado e ativo, recebe null.
//
// Hoje ninguém consome. Na fase que liga o Patrimônio ao Colabora (bloco "Equipamento" dentro do chamado), entram aqui
// `TicketAssetSection` e `getAssetTicketContext`, e o Colabora ganha um `patrimonio-bridge.ts`. O Colabora NÃO declara
// este plugin em `dependencies` (quem declara a dependência opcional é o Patrimônio): as duas declarações formam um
// ciclo que bloqueia os dois.

export { patrimonioBreadcrumbSegments } from "./breadcrumbs";
export { PATRIMONIO_PERMISSIONS } from "./shared/permissions";
export type { PatrimonioPermission } from "./shared/permissions";

export type { AssetDetail, AssetEventView, AssetStatus, AssetSummary, Capabilities, LabelResolution, Person, SectorFeature, SectorInfo, StockItemDetail, StockItemSummary } from "./contracts/types";
