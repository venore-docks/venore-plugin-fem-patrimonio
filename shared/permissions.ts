// Permissões do plugin (declaradas no manifest.ts). Puro: servidor e navegador.
//
// Os papéis (TI, Gestor geral...) são papéis personalizados montados em /admin/rbac com um subconjunto destas chaves.
// As permissões do almoxarifado (patrimonio.almox.*) entram junto com o módulo, na versão 0.2.
export const PATRIMONIO_PERMISSIONS = {
  assetsView: "patrimonio.ativos.ver",
  assetsRegister: "patrimonio.ativos.cadastrar",
  assetsIntervene: "patrimonio.ativos.intervir",
  assetsMove: "patrimonio.ativos.mover",
  costsView: "patrimonio.custos.ver",
  labelsGenerate: "patrimonio.etiquetas.gerar",
  settingsManage: "patrimonio.settings.manage",
} as const;

export type PatrimonioPermission = (typeof PATRIMONIO_PERMISSIONS)[keyof typeof PATRIMONIO_PERMISSIONS];

export const ALL_PATRIMONIO_PERMISSIONS: readonly PatrimonioPermission[] = Object.values(PATRIMONIO_PERMISSIONS);
