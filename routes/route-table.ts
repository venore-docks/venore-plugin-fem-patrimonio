import { asPluginPage, type PluginRouteTable } from "@venore/plugin-sdk";
import PatrimonioAdminPage from "./admin/page";
import { AssetPage, AssetsPage, EditAssetPage, HomePage, InterventionPage, LabelBatchPage, LabelPrintPage, LabelsPage, NewAssetPage, ReadPage, ResolveLabelPage } from "./public/pages";

// Telas do Patrimônio dentro da casca do portal. `q/:codigo` é o endereço que vai no QR de toda etiqueta: curto, e
// não muda se o equipamento mudar de número, local ou nome. A folha de impressão de um lote fica em /ext (sem a casca),
// para o papel sair só com as etiquetas.
export const patrimonioRouteTable: PluginRouteTable = {
  admin: [{ pattern: "", Component: asPluginPage(PatrimonioAdminPage) }],
  public: [
    { pattern: "q/:codigo", Component: asPluginPage(ResolveLabelPage) },
    { pattern: "patrimonio", Component: asPluginPage(HomePage) },
    { pattern: "patrimonio/ler", Component: asPluginPage(ReadPage) },
    { pattern: "patrimonio/equipamentos", Component: asPluginPage(AssetsPage) },
    { pattern: "patrimonio/equipamentos/novo", Component: asPluginPage(NewAssetPage) },
    { pattern: "patrimonio/equipamentos/:assetId", Component: asPluginPage(AssetPage) },
    { pattern: "patrimonio/equipamentos/:assetId/intervencao", Component: asPluginPage(InterventionPage) },
    { pattern: "patrimonio/equipamentos/:assetId/editar", Component: asPluginPage(EditAssetPage) },
    { pattern: "patrimonio/etiquetas", Component: asPluginPage(LabelsPage) },
    { pattern: "patrimonio/etiquetas/:lote", Component: asPluginPage(LabelBatchPage) },
  ],
  standalone: [{ pattern: "patrimonio/etiquetas/:lote", Component: asPluginPage(LabelPrintPage) }],
};
