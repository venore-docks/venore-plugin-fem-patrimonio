import type { BreadcrumbSegmentDefinition } from "@venore/plugin-sdk";
import { dynamicBreadcrumbSegment, staticBreadcrumbSegment } from "@venore/plugin-sdk";

// Trilha das telas do Patrimônio e do admin. Tudo que é de um setor fica sob patrimonio/:setor. Os rótulos dinâmicos
// (setor, equipamento, item) só saem para quem atua no setor; os handlers conferem isso. Imports preguiçosos: este
// arquivo entra nos registros do core.
const sector = (...rest: string[]) => ["patrimonio", ":setor", ...rest];

export const patrimonioBreadcrumbSegments: BreadcrumbSegmentDefinition[] = [
  staticBreadcrumbSegment({ key: "patrimonio.admin", segments: ["admin", "patrimonio"], label: "Patrimônio" }),
  staticBreadcrumbSegment({ key: "patrimonio.public", segments: ["patrimonio"], label: "Patrimônio" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.places", segments: ["patrimonio", "locais"], label: "Locais" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.teams", segments: ["patrimonio", "equipes"], label: "Equipes" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.suppliers", segments: ["patrimonio", "fornecedores"], label: "Fornecedores" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.mine", segments: ["patrimonio", "meus"], label: "Meus equipamentos" }),
  dynamicBreadcrumbSegment({
    key: "patrimonio.public.sector",
    segments: sector(),
    paramName: "setor",
    resolveLabel: async (slug) => {
      // Endereços reservados não são setores: se esta regra casar antes da fixa, o rótulo é o mesmo.
      const reserved: Record<string, string> = { locais: "Locais", equipes: "Equipes", fornecedores: "Fornecedores", meus: "Meus equipamentos" };
      if (reserved[slug]) return reserved[slug];
      const { getAccess } = await import("./shared/access");
      const access = await getAccess();
      return access.success ? (access.data.sectors.find((item) => item.sector.slug === slug)?.sector.name ?? null) : null;
    },
  }),
  staticBreadcrumbSegment({ key: "patrimonio.public.read", segments: sector("ler"), label: "Ler etiqueta" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.assets", segments: sector("equipamentos"), label: "Equipamentos" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.assets.new", segments: sector("equipamentos", "novo"), label: "Cadastrar" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.inventory", segments: sector("conferencia"), label: "Conferência" }),
  dynamicBreadcrumbSegment({ key: "patrimonio.public.inventory.item", segments: sector("conferencia", ":inventoryId"), paramName: "inventoryId", resolveLabel: () => "Local" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.assets.import", segments: sector("equipamentos", "importar"), label: "Importar planilha" }),
  dynamicBreadcrumbSegment({
    key: "patrimonio.public.asset",
    segments: sector("equipamentos", ":assetId"),
    paramName: "assetId",
    // Número de patrimônio. O handler é o mesmo da ficha (com `cache`): o banco é lido uma vez por requisição.
    resolveLabel: async (assetId) => {
      const { getAssetHandler } = await import("./features/get-asset/handler");
      const result = await getAssetHandler(assetId);
      return result.success ? result.data.assetNumber : null;
    },
  }),
  staticBreadcrumbSegment({ key: "patrimonio.public.asset.intervention", segments: sector("equipamentos", ":assetId", "intervencao"), label: "Intervenção" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.asset.edit", segments: sector("equipamentos", ":assetId", "editar"), label: "Corrigir cadastro" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.stock", segments: sector("estoque"), label: "Estoque" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.stock.new", segments: sector("estoque", "novo"), label: "Cadastrar item" }),
  dynamicBreadcrumbSegment({
    key: "patrimonio.public.stock.item",
    segments: sector("estoque", ":itemId"),
    paramName: "itemId",
    resolveLabel: async (itemId) => {
      const { getStockItemHandler } = await import("./features/get-stock-item/handler");
      const result = await getStockItemHandler(itemId);
      return result.success ? result.data.name : null;
    },
  }),
  staticBreadcrumbSegment({ key: "patrimonio.public.stock.item.edit", segments: sector("estoque", ":itemId", "editar"), label: "Corrigir cadastro" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.labels", segments: sector("etiquetas"), label: "Etiquetas" }),
  dynamicBreadcrumbSegment({ key: "patrimonio.public.batch", segments: sector("etiquetas", ":lote"), paramName: "lote", resolveLabel: (lote) => (/^\d+$/.test(lote) ? `Lote ${lote}` : null) }),
  staticBreadcrumbSegment({ key: "patrimonio.public.reports", segments: sector("relatorios"), label: "Relatórios" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.manage", segments: sector("gestao"), label: "Gestão" }),
];
