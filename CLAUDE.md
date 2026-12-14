# @venore/plugin-fem-patrimonio — instruções para o Claude

Plugin do Venore Docks (key `patrimonio`), instalado no core como dependência git. Este repo não roda sozinho:
typecheck, lint e testes rodam **a partir do core**. Visão geral: `README.md`.

## Regras de arquitetura

As do core: `AGENTS.md` (camadas handler → service → store, `OperationResult<T>`), `.claude/rules/plugin-routes.md`
(toda rota em `routes/route-table.ts`), `.claude/rules/css-tokens.md` (só tokens) e `.claude/rules/ui-design.md` (cor só
para o que pede ação, uma ação principal por bloco, um nível de caixa). Identificadores em inglês; comentários e textos
de tela em português.

## Pontos que importam

- **Camadas.** `features/<caso>/handler.ts` exige a permissão (`requireAccess`) e lê o que veio do navegador;
  `service.ts` decide; as regras puras ficam em `shared/rules/*` e devolvem um `AssetPlan` (o que muda no equipamento e
  o registro que entra no histórico), gravado por `shared/apply-plan.ts`.
- **Toda escrita em uma transação** (`shared/stores/unit-of-work.ts`, `inTransaction`): o service recebe uma `Unit`; se
  devolver falha, nada é gravado. `lockAsset`/`lockLabel` travam a linha (`SELECT … FOR UPDATE`). Ordem das travas:
  equipamento, depois etiqueta. Os índices únicos (patrimônio, etiqueta, um estorno por registro) são a última barreira
  contra dois envios simultâneos e viram uma falha legível (`CONFLICT`).
- **Nada se apaga.** `asset_events` só recebe inserções. Erro se desfaz com estorno (`planReversal`), que é outro
  registro e não se estorna. Local e situação só voltam se nada mudou depois; numa intervenção, cada efeito volta se
  ainda está como ela deixou. Locais e categorias são desativados, nunca apagados.
- **Separação por setor vale no servidor** (`shared/access.ts`). A tela usa `capabilities` só para esconder. Valores
  (compra, mão de obra) saem do servidor apenas para quem tem `patrimonio.custos.ver`: o texto de cada registro é
  montado no servidor por `describeEvent(..., { canSeeCosts })`. Quem não vê valores também não os informa (o que vier
  é ignorado) e a correção feita por essa pessoa preserva o valor gravado.
- **Etiqueta** (`shared/rules/labels.ts`): 6 caracteres de um alfabeto sem os pares que se confundem. Nasce livre, num
  lote; é ligada a um alvo uma vez e nunca troca. O QR leva só `<portal>/q/<código>`. O plugin lê apenas as etiquetas
  que ele gerou. `labels.target_type` já prevê `material` (0.2).
- **Horas de lâmpada** vêm de `asset_categories.tracks_lamp_hours`, não do nome da categoria.
- **Pessoas = e-mail minúsculo**; o nome é copiado para o registro. **Datas** são dias (AAAA-MM-DD) no fuso de São
  Paulo (`shared/dates.ts`). **Dinheiro** em centavos inteiros (`shared/rules/money.ts`).
- **Telas** (`routes/public/pages.tsx`): cada página chama `enter()` (plugin ativo, login, alguma permissão) e confere
  a permissão da tela; sem acesso, `notFound()`. Mudança sem diálogo de confirmação: grava e oferece "Desfazer" no aviso
  (`routes/ui/use-run.ts`). A folha de impressão é a única rota `standalone` (`/ext/...`).
- **Colabora** é dependência OPCIONAL, declarada só aqui (`manifest.ts`). Quando a ligação entrar, sempre por
  `importActivePluginBarrel`, nunca import direto; o Colabora não declara este plugin (as duas declarações formam ciclo).
- **Banco**: schema `patrimonio` (`database/schema/index.ts`). Migration nova: mudar o schema e rodar
  `powershell -NoProfile -File scripts\db-generate.ps1 -Name <nome>` (nunca editar `_journal.json`). Scripts `.ps1` só
  em ASCII.

## Verificar

Com o core em `../venore-docks`, sempre pelo PowerShell (no Git Bash o vitest do core falha):

```powershell
powershell -NoProfile -File scripts\verify.ps1
```

Roda os testes unitários, o `tsc` e o `eslint` do core com este repo apontado como dependência, e devolve o core ao
estado anterior no fim (`-Only tests|tsc|lint` roda uma etapa só). Os testes dos casos de uso
(`features/equipamentos.test.ts`) usam um banco em memória (`tests/support/fake-world.ts`): cobrem as regras, não a
concorrência nem o SQL.

## Versão

`package.json#version` = `manifest.ts#version` = tag `vX.Y.Z`. O workflow `tag-release` cria a tag quando a versão nova
chega no `main`. O core passa a usar a versão nova com a skill `bump-plugin` do core. O repo precisa ser **público**.
