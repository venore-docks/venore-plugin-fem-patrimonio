import type { PluginManifest } from "@venore/plugin-sdk";

// Faixa escrita à mão, não importada do CORE_VERSION corrente (mesmo motivo dos outros plugins:
// importar a versão corrente tornaria a checagem sempre trivial).
export const patrimonioManifest: PluginManifest = {
  manifestVersion: "1.0.0",
  key: "patrimonio",
  name: "Patrimônio",
  version: "0.1.0",
  description:
    "Patrimônio: cada equipamento tem uma etiqueta QR que abre a ficha dele, com local, situação e o histórico de intervenções. Quem atende lê a etiqueta no celular, registra o que fez e, se a etiqueta ainda é nova, cadastra o equipamento na hora. Nada se apaga: erros se desfazem com estorno.",
  compatibility: { coreVersion: ">=2.0.0 <3.0.0" },
  // Colabora: opcional (abrir chamado pela ficha e nota no chamado, a partir da 0.4, por importActivePluginBarrel).
  // O Colabora NÃO declara este plugin: as duas declarações formam um ciclo que bloqueia os dois.
  dependencies: [{ pluginKey: "colabora", type: "optional" }],
  // Banco próprio: schema Postgres `patrimonio`. O core aplica as migrations pendentes ao instalar e a cada build.
  migrationsPath: "./migrations",
  permissions: [
    { key: "patrimonio.ativos.ver", label: "Ver equipamentos e fichas" },
    { key: "patrimonio.ativos.cadastrar", label: "Cadastrar e corrigir equipamentos" },
    { key: "patrimonio.ativos.intervir", label: "Registrar intervenções em equipamentos" },
    { key: "patrimonio.ativos.mover", label: "Mudar local e situação de equipamentos (inclui dar baixa)" },
    { key: "patrimonio.custos.ver", label: "Ver e informar valores (compra e mão de obra)" },
    { key: "patrimonio.etiquetas.gerar", label: "Gerar e imprimir lotes de etiquetas QR" },
    { key: "patrimonio.settings.manage", label: "Administrar o Patrimônio (locais e categorias)" },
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
