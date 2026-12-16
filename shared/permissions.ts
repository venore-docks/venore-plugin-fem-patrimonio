// As permissões do plugin no RBAC do core (declaradas no manifest.ts). Puro: servidor e navegador.
//
// `menu` só mostra o item "Patrimônio" no menu do portal (o item é do CMS, com rota /patrimonio e esta permissão).
// `settingsManage` abre /admin/patrimonio, que só cria setores, escolhe os recursos de cada um e define os
// administradores. O que cada pessoa faz em /patrimonio NÃO vem do RBAC: vem do vínculo com o setor
// (shared/access.ts, shared/features.ts).
export const PATRIMONIO_PERMISSIONS = {
  menu: "patrimonio.menu",
  settingsManage: "patrimonio.settings.manage",
  /** Abre /patrimonio/meus: os equipamentos sob a responsabilidade da própria pessoa, sem valores. */
  myAssets: "patrimonio.meus-equipamentos",
} as const;

export type PatrimonioPermission = (typeof PATRIMONIO_PERMISSIONS)[keyof typeof PATRIMONIO_PERMISSIONS];
