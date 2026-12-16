import type { PluginManifest } from "@venore/plugin-sdk";

// Faixa escrita à mão, não importada do CORE_VERSION corrente (mesmo motivo dos outros plugins:
// importar a versão corrente tornaria a checagem sempre trivial).
export const patrimonioManifest: PluginManifest = {
  manifestVersion: "1.0.0",
  key: "patrimonio",
  name: "Patrimônio",
  version: "0.4.0",
  description:
    "Patrimônio por setor: a administração do portal cria os setores (Almoxarifado, Tecnologia, Editora...), escolhe os recursos de cada um e define quem os administra. Cada setor usa o que precisa: equipamentos com ficha e histórico, manutenção, empréstimos, estoque por quantidade, etiquetas QR, valores. O administrador do setor inclui os agentes, libera o que cada um faz e vê os relatórios. Nada se apaga: erros se desfazem com estorno.",
  compatibility: { coreVersion: ">=2.0.0 <3.0.0" },
  // Colabora: opcional (abrir chamado pela ficha e nota no chamado, a partir da 0.4, por importActivePluginBarrel).
  // O Colabora NÃO declara este plugin: as duas declarações formam um ciclo que bloqueia os dois.
  dependencies: [{ pluginKey: "colabora", type: "optional" }],
  // Banco próprio: schema Postgres `patrimonio`. O core aplica as migrations pendentes ao instalar e a cada build.
  migrationsPath: "./migrations",
  // Três permissões no RBAC do core. `patrimonio.meus-equipamentos` abre /patrimonio/meus (só o que é da pessoa). `patrimonio.menu` só mostra o item "Patrimônio" no menu do portal (item de menu do
  // CMS com rota /patrimonio e esta permissão). `patrimonio.settings.manage` abre /admin/patrimonio. Nenhuma das duas
  // dá acesso a /patrimonio: ele vem do vínculo da pessoa com um setor (administrador ou agente), guardado no plugin.
  permissions: [
    { key: "patrimonio.menu", label: "Ver o Patrimônio no menu do portal (o acesso às telas vem do vínculo com um setor)" },
    { key: "patrimonio.settings.manage", label: "Administrar o Patrimônio (criar setores e definir quem os administra)" },
    { key: "patrimonio.meus-equipamentos", label: "Ver os equipamentos sob a própria responsabilidade (Meus equipamentos, sem valores)" },
  ],
  navigation: [
    {
      key: "patrimonio.admin",
      label: "Patrimônio",
      href: "/admin/patrimonio",
      icon: "qr-code",
      groupKey: "plugins",
      groupLabel: "Plugins",
      groupOrder: 30,
      order: 60,
      requiredPermission: "patrimonio.settings.manage",
    },
  ],
};
