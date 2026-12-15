import type { PluginManifest } from "@venore/plugin-sdk";

// Faixa escrita à mão, não importada do CORE_VERSION corrente (mesmo motivo dos outros plugins:
// importar a versão corrente tornaria a checagem sempre trivial).
export const patrimonioManifest: PluginManifest = {
  manifestVersion: "1.0.0",
  key: "patrimonio",
  name: "Patrimônio",
  version: "0.2.0",
  description:
    "Patrimônio por setor: a administração do portal cria os setores (Almoxarifado, Tecnologia, Editora...), escolhe os recursos de cada um e define quem os administra. Cada setor usa o que precisa: equipamentos com ficha e histórico, manutenção, empréstimos, estoque por quantidade, etiquetas QR, valores. O administrador do setor inclui os agentes, libera o que cada um faz e vê os relatórios. Nada se apaga: erros se desfazem com estorno.",
  compatibility: { coreVersion: ">=2.0.0 <3.0.0" },
  // Colabora: opcional (abrir chamado pela ficha e nota no chamado, a partir da 0.4, por importActivePluginBarrel).
  // O Colabora NÃO declara este plugin: as duas declarações formam um ciclo que bloqueia os dois.
  dependencies: [{ pluginKey: "colabora", type: "optional" }],
  // Banco próprio: schema Postgres `patrimonio`. O core aplica as migrations pendentes ao instalar e a cada build.
  migrationsPath: "./migrations",
  // Uma permissão só no RBAC do core: abre /admin/patrimonio (criar setores e definir administradores). O acesso a
  // /patrimonio NÃO vem daqui: vem do vínculo da pessoa com um setor (administrador ou agente), guardado no plugin.
  permissions: [{ key: "patrimonio.settings.manage", label: "Administrar o Patrimônio (criar setores e definir quem os administra)" }],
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
