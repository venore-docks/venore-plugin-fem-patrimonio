import { asPluginPage, type PluginRouteTable } from "@venore/plugin-sdk";
import PatrimonioAdminPage from "./admin/page";
import {
  AssetPage,
  AssetsPage,
  EditAssetPage,
  EditStockItemPage,
  HomePage,
  ImportAssetsPage,
  InterventionPage,
  LabelBatchPage,
  AssetLabelPrintPage,
  LabelPrintPage,
  LabelsPage,
  ManagePage,
  MyAssetsPage,
  NewAssetPage,
  NewStockItemPage,
  PlacesPage,
  ReadPage,
  ReportPage,
  ResolveLabelPage,
  SectorHomePage,
  StockItemPage,
  StockPage,
  InventoriesPage,
  InventoryPage,
  SuppliersPage,
  TeamsPage,
} from "./public/pages";

// Telas do Patrimônio dentro da casca do portal. Tudo que é de um setor fica em patrimonio/:setor/... A primeira regra
// que casa vence, então os caminhos fixos ("novo") vêm antes dos que têm parâmetro. `q/:codigo` é o endereço que vai
// no QR de toda etiqueta: curto, sem setor (a etiqueta sabe de que setor é) e não muda se o equipamento mudar de
// número, local ou nome. A folha de impressão de um lote fica em /ext (sem a casca), para o papel sair só com as
// etiquetas.
export const patrimonioRouteTable: PluginRouteTable = {
  admin: [{ pattern: "", Component: asPluginPage(PatrimonioAdminPage) }],
  public: [
    { pattern: "q/:codigo", Component: asPluginPage(ResolveLabelPage) },
    { pattern: "patrimonio", Component: asPluginPage(HomePage) },
    // Antes de "patrimonio/:setor": "locais", "equipes" e "meus" são fixos (e reservados: nenhum setor tem esses endereços).
    { pattern: "patrimonio/locais", Component: asPluginPage(PlacesPage) },
    { pattern: "patrimonio/equipes", Component: asPluginPage(TeamsPage) },
    { pattern: "patrimonio/fornecedores", Component: asPluginPage(SuppliersPage) },
    { pattern: "patrimonio/meus", Component: asPluginPage(MyAssetsPage) },
    { pattern: "patrimonio/:setor", Component: asPluginPage(SectorHomePage) },
    { pattern: "patrimonio/:setor/ler", Component: asPluginPage(ReadPage) },
    { pattern: "patrimonio/:setor/equipamentos", Component: asPluginPage(AssetsPage) },
    { pattern: "patrimonio/:setor/equipamentos/novo", Component: asPluginPage(NewAssetPage) },
    { pattern: "patrimonio/:setor/equipamentos/importar", Component: asPluginPage(ImportAssetsPage) },
    { pattern: "patrimonio/:setor/equipamentos/:assetId", Component: asPluginPage(AssetPage) },
    { pattern: "patrimonio/:setor/equipamentos/:assetId/intervencao", Component: asPluginPage(InterventionPage) },
    { pattern: "patrimonio/:setor/equipamentos/:assetId/editar", Component: asPluginPage(EditAssetPage) },
    { pattern: "patrimonio/:setor/conferencia", Component: asPluginPage(InventoriesPage) },
    { pattern: "patrimonio/:setor/conferencia/:inventoryId", Component: asPluginPage(InventoryPage) },
    { pattern: "patrimonio/:setor/estoque", Component: asPluginPage(StockPage) },
    { pattern: "patrimonio/:setor/estoque/novo", Component: asPluginPage(NewStockItemPage) },
    { pattern: "patrimonio/:setor/estoque/:itemId", Component: asPluginPage(StockItemPage) },
    { pattern: "patrimonio/:setor/estoque/:itemId/editar", Component: asPluginPage(EditStockItemPage) },
    { pattern: "patrimonio/:setor/etiquetas", Component: asPluginPage(LabelsPage) },
    { pattern: "patrimonio/:setor/etiquetas/:lote", Component: asPluginPage(LabelBatchPage) },
    { pattern: "patrimonio/:setor/relatorios", Component: asPluginPage(ReportPage) },
    { pattern: "patrimonio/:setor/gestao", Component: asPluginPage(ManagePage) },
  ],
  standalone: [
    { pattern: "patrimonio/etiquetas/:lote", Component: asPluginPage(LabelPrintPage) },
    { pattern: "patrimonio/etiqueta/:assetId", Component: asPluginPage(AssetLabelPrintPage) },
  ],
};
