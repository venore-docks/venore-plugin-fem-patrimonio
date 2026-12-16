# @venore/plugin-fem-patrimonio — instruções para o Claude

Plugin do Venore Docks (key `patrimonio`), instalado no core como dependência git. Este repo não roda sozinho:
typecheck, lint e testes rodam **a partir do core**. Visão geral: `README.md`.

## Regras de arquitetura

As do core: `AGENTS.md` (camadas handler → service → store, `OperationResult<T>`), `.claude/rules/plugin-routes.md`
(toda rota em `routes/route-table.ts`), `.claude/rules/css-tokens.md` (só tokens) e `.claude/rules/ui-design.md` (cor só
para o que pede ação, uma ação principal por bloco, um nível de caixa). Identificadores em inglês; comentários e textos
de tela em português.

## Pontos que importam

- **Setores.** Tudo é de um setor (`sectors`): categorias, equipamentos, lotes de etiquetas, itens de estoque. O setor
  tem `features` (recursos ligados: `shared/features.ts`) e pessoas (`sector_members`: `admin` ou `agent` com
  `grants`). `capabilitiesFor(features, role, grants)` diz o que a pessoa pode: recurso ligado E (administrador OU
  liberação). `/admin/patrimonio` só cria setores, escolhe recursos, define administradores (dos setores e dos locais) e as cores dos selos;
  agentes, categorias e relatórios são do administrador do setor, em `/patrimonio/:setor/gestao`; locais, em
  `/patrimonio/locais`.
- **Acesso não vem do RBAC.** No core há três permissões: `patrimonio.menu` (só o item de menu do CMS que leva a
  `/patrimonio`), `patrimonio.settings.manage` (abre o admin) e `patrimonio.meus-equipamentos` (abre só
  `/patrimonio/meus`, com o que é da própria pessoa). Nenhuma dá acesso às telas de setor: nelas entra quem tem
  vínculo com algum setor; não há atalho para superadmin.
- **Camadas.** `features/<caso>/handler.ts` pede o setor e a capacidade (`requireSector`, ou `requireAssetSector` /
  `requireStockItemSector` quando a tela manda só o id) e lê o que veio do navegador; `service.ts` recebe o
  `SectorAccess`, decide e confere de novo se a linha é do setor (`outsideSector`); as regras puras ficam em
  `shared/rules/*` e devolvem um plano (`AssetPlan`, `StockPlan`), gravado na transação. `shared/sector-access.ts` é
  puro (os testes o usam); `shared/access.ts` lê a sessão e os vínculos.
- **Toda escrita em uma transação** (`shared/stores/unit-of-work.ts`, `inTransaction`): o service recebe uma `Unit`; se
  devolver falha, nada é gravado. `lockAsset`/`lockLabel` travam a linha (`SELECT … FOR UPDATE`). Ordem das travas:
  equipamento, depois etiqueta. Os índices únicos (patrimônio, etiqueta, um estorno por registro) são a última barreira
  contra dois envios simultâneos e viram uma falha legível (`CONFLICT`).
- **Nada se apaga.** `asset_events` e `stock_movements` só recebem inserções. Erro se desfaz com estorno (`planReversal`), que é outro
  registro e não se estorna. Local e situação só voltam se nada mudou depois; numa intervenção, cada efeito volta se
  ainda está como ela deixou. Locais, categorias, itens de estoque e setores são desativados; categoria, unidade, bloco, local e fornecedor que
  NUNCA foram usados também se apagam (`features/delete-records`, `Unit.recordUsage`: nenhum equipamento, estoque,
  lote, conferência, mescla nem registro do histórico aponta para eles), com diálogo de confirmação. A exceção é `sector_members`, que
  é configuração: tirar uma pessoa do setor apaga o vínculo (os registros dela guardam o nome copiado). A outra é
  apagar equipamento (`features/delete-asset`, `Unit.purgeAsset`): só o administrador do setor (`manageSector`),
  para cadastro errado ou de teste, com o número de patrimônio digitado (`deleteConfirmationMatches`, conferido no
  servidor). Leva o histórico, vínculos, itens de conferência, chamados ligados e aceites; a etiqueta volta a ficar
  livre. Equipamento que existiu sai de uso pela baixa ("Dar baixa", à vista na ficha). Os dois pedem diálogo de
  confirmação (exceção pedida à regra "grava e oferece Desfazer").
- **Separação por setor vale no servidor** (`shared/access.ts`). A tela usa `capabilities` só para esconder. Registro
  de outro setor responde "não encontrado" (nem a existência é revelada). Valores (compra, mão de obra, custo do
  estoque) saem do servidor apenas para quem tem `viewCosts` no setor: o texto de cada registro é montado no servidor
  por `describeEvent` / `describeMovement(..., { canSeeCosts })`. Quem não vê valores também não os informa (o que vier
  é ignorado) e a correção feita por essa pessoa preserva o valor gravado.
- **Locais** (`shared/rules/places.ts`, `features/manage-places`): FEM (raiz fixa, não é linha) > `units` >
  `location_areas` > `locations`, unidade e bloco opcionais. Unicidade pela chave `placeKey` (sem acento, zeros e
  abreviações) dentro do `scope` (`<unidade>/<bloco>`), índice parcial só entre ativos. Mescla (`location_merges`)
  move equipamentos (um `moved` com `mergeId` cada, que só se desfaz desfazendo a mescla) e itens de estoque, e
  desativa a origem (`merged_into_id`). Quem administra locais está em `location_admins` (`Access.isLocationAdmin`);
  administrador de setor cria e corrige locais (`requirePlaces("edit" | "manage")`).
- **Etiqueta** (`shared/rules/labels.ts`): 6 caracteres, mostrados em dois grupos (`formatLabelCode`: `PRJ AAC`). Os
  3 primeiros são o prefixo da categoria (`asset_categories.label_prefix`: 3 letras definidas pelo administrador do
  setor, únicas na instituição, fixas depois do primeiro lote; NENHUM prefixo fica no código); os 3 últimos, a
  sequência num alfabeto sem os pares que se confundem (`nextSequenceCodes`, com a categoria travada por
  `lockCategory`). O lote é de uma categoria (`label_batches.category_id`) e a etiqueta só se liga a equipamento dela
  (`labelProblem`); lote antigo, sem categoria, tem códigos sorteados e serve a qualquer categoria. Nasce livre, num lote. A etiqueta livre que nunca passou por equipamento (nem no histórico) se apaga
  (`features/delete-labels`, administrador do setor, pela página do lote); lote sem etiqueta some junto. Só a edição do cadastro (`editAsset`) troca a etiqueta de um
  equipamento: a nova precisa ser livre do setor, a antiga volta a ficar livre (`releaseLabel`) e o histórico guarda
  `labelCode` de/para. Ler o QR (`linkLabel`) só liga etiqueta em quem está sem. O QR leva só `<portal>/q/<código>`. O plugin lê apenas as etiquetas
  que ele gerou. O lote é de um setor e a etiqueta só se liga a equipamento desse setor. `labels.target_type` já
  prevê outros alvos (item de estoque ainda não tem etiqueta).
- **Número de patrimônio** (`shared/rules/asset-number.ts`): 6 dígitos, guardados só com os dígitos
  (`normalizeAssetNumber`) e mostrados como `000 000` (`formatAssetNumber`). Outro formato fica como foi digitado.
  Único na instituição; corrigido pela edição, com registro no histórico.
- **Etiqueta impressa** (`routes/ui/label-sheet.tsx`, `shared/rules/label-layout.ts`): QR à esquerda; à direita logo,
  código, fio e linhas (setor, `Pat. 000 000`). O código e o QR não mudam; o texto é do momento da impressão (reimprimir
  pela ficha: `/ext/patrimonio/etiqueta/:assetId`). A logo entra se `display_settings.label_logo` (em
  `/admin/patrimonio`): a imagem enviada lá (`label_logo_media_id`, mídia pública do core) ou, sem ela, a logo
  própria da marca do portal. Preto puro: texto e fio em SVG, nunca cor do tema. "Baixar PDF" monta o mesmo desenho no navegador
  (`routes/ui/label-pdf.ts`, `pdf-lib`, posições de `labelPosition`), com a página do papel do modelo (padrão: A4
  70 × 37 mm). Modelo é folha ou rolo (`kind`); o papel para cortar (`cut`) sai com marcas de corte na margem
  (`cropMarks`), nunca sobre a etiqueta.
- **Selos dos códigos** (`routes/views/code-badge.tsx`, `shared/rules/badges.ts`): etiqueta e patrimônio aparecem em
  selos nas listas e na ficha, a etiqueta primeiro. O tom de cada um vem de `display_settings` (uma linha, configurada
  em `/admin/patrimonio`; sem linha, os padrões) e vira tokens do tema; nunca cor literal.
- **Campos extras** (`shared/rules/custom-fields.ts`): `asset_categories.custom_fields` define (chave fixa, rótulo
  que pode mudar); `assets.custom_values` guarda texto por chave (data AAAA-MM-DD, número com ponto). Valor de campo
  que saiu da categoria fica gravado e some da tela. No histórico: `custom.<chave>` com o rótulo copiado
  (`FieldChange.label`).
- **Responsável** (`shared/responsible.ts`): pessoa com conta no portal (`responsible_email`/`_name`) e/ou equipe
  (`team_id`); `responsible_since` anda junto com os dois. Equipes (`teams`, `team_members`) são da instituição,
  como os locais (`requirePlaces("edit")`); a equipe é desativada, o membro é apagado (configuração). Equipes saíram
  de uso nas telas (quem atua é a pessoa vinculada ao setor): sem link, e o campo só aparece no equipamento que ainda
  tem `team_id`, para tirá-lo. Os dados e a página `/patrimonio/equipes` continuam, sem entrada.
  `custodian_name` é só "Quem usa", texto livre.
- **Meus equipamentos** (`features/my-assets`): porta pelo RBAC (`patrimonio.meus-equipamentos`,
  `requireMyAssets`), não pelo setor. Devolve só o que é da pessoa (ou de equipe dela), sem valores; equipamento de
  outro responde "não encontrado". Termo (`shared/rules/responsibility.ts`, recurso `responsibility_term`): o
  aceite só se insere e vale se `accepted_at >= responsible_since` (os dois do relógio do servidor, passado como
  `now`).
- **Importação** (`shared/rules/import.ts`, `features/import-assets`): a tela lê o arquivo
  (`routes/ui/sheet-read.ts`) e manda a tabela; `planImport` confere com `parseAssetFields`; prévia e confirmação
  usam o mesmo plano, e a confirmação grava as linhas certas numa transação. Nada é criado pelo nome (categoria,
  local, equipe).
- **Manutenção em aberto** (`planStatusChange`, `planMaintenanceUpdate`): `maintenance_due_on`,
  `maintenance_supplier_id` e `maintenance_note` só existem em "em manutenção" / "aguardando peça"
  (`inMaintenance`); sair dessas situações limpa, e o registro guarda o que havia (`maintenanceBefore`) para o
  estorno devolver. Retorno vencido é aviso (`assetWarnings`), não situação. Fornecedores (`suppliers`) são da
  instituição, como locais e equipes; `resolveSupplier` aceita o desativado só se já era o do equipamento.
- **Vínculos** (`shared/rules/links.ts`, `features/link-assets`): `asset_links`, só entre equipamentos do mesmo
  setor; `part_of` = `asset_id` faz parte de `related_asset_id`. Desfeito com `removed_at`, nunca apagado.
- **Conferência** (`shared/rules/inventory.ts`, `features/inventory`): `inventories` + `inventory_items`. A lista
  esperada é tirada no início; ler um equipamento de outro local cria a linha com `expected` falso. A conferência
  NÃO muda equipamento: trazer para o local é `moveAsset`. Encerrada (`closed_at`), não muda mais.
- **Chamados do Colabora** (`features/ticket-assets`, `shared/rules/tickets.ts`): a porta NÃO é o vínculo com o
  setor (quem abre chamado quase nunca atua nele), e sim o recurso `tickets` do setor do equipamento. Sai só o que
  identifica o bem (`TicketAsset`), nunca valores, responsável ou histórico. `asset_tickets` só recebe inserções.
  O botão da câmera (`TicketAssetScanner`) avisa a página por evento na janela (`TICKET_ASSET_READ_EVENT`).
  `findAssetIdByCode` resolve etiqueta QR, etiqueta antiga e número de patrimônio (este com a pontuação digitada).
- **Empréstimo** (`planLoan`/`planReturn`): `assets.loaned_to` e `loan_due_on`; atraso é aviso, não situação. Não se
  dá baixa em equipamento emprestado.
- **Estoque** (`shared/rules/stock.ts`): o saldo (`stock_items.quantity`) só muda junto com uma movimentação, com o
  item travado (`lockStockItem`); nunca fica negativo. O saldo inicial é a primeira entrada.
- **Horas de lâmpada** vêm de `asset_categories.tracks_lamp_hours` (e do recurso `lamp_hours` do setor), não do nome
  da categoria.
- **Escolher pessoa** (`routes/ui/person-picker.tsx`, `features/search-people`): todo campo de pessoa do portal usa o
  `PersonPicker` (busca por nome enquanto digita, como no resto do site); nunca um campo só de e-mail. A busca
  (`searchPeopleAction`) só responde a quem tem papel aqui; o valor que sai é sempre o e-mail.
- **Pessoas = e-mail minúsculo**; o nome é copiado para o registro. **Datas** são dias (AAAA-MM-DD) no fuso de São
  Paulo (`shared/dates.ts`). **Dinheiro** em centavos inteiros (`shared/rules/money.ts`).
- **Telas** (`routes/public/pages.tsx`): cada página chama `enterSector()` (plugin ativo, login, vínculo com o setor do
  endereço e a capacidade da tela); sem acesso, `notFound()`. Em `route-table.ts` a primeira regra que casa vence:
  caminho fixo (`novo`) antes do que tem parâmetro. Mudança sem diálogo de confirmação: grava e oferece "Desfazer" no aviso
  (`routes/ui/use-run.ts`). A folha de impressão é a única rota `standalone` (`/ext/...`). A entrada `/patrimonio`
  leva direto ao setor de quem tem um só e lista apenas os setores da pessoa; Locais e Fornecedores são abas do
  setor para quem pode cuidar deles (`SectorNav.places` = `canEditPlaces`), com `?setor=` no endereço para as abas
  continuarem; Meus equipamentos aparece
  como uma linha só quando a pessoa tem algum.
- **Colabora** é dependência OPCIONAL, declarada só aqui (`manifest.ts`). A ligação é sempre por
  `importActivePluginBarrel` (`shared/colabora-bridge.ts`), nunca import direto, com tipos estruturais; o Colabora
  não declara este plugin (as duas declarações formam ciclo) e consome o barrel daqui (`index.ts`): mudar uma
  função exportada = mudar o `patrimonio-bridge.ts` de lá.
- **Anexos não existem**: o armazenamento do core só restringe arquivo por permissão do RBAC, e aqui o acesso é por
  setor. Não usar categoria restrita por RBAC para "resolver": vaza entre setores.
- **Banco**: schema `patrimonio` (`database/schema/index.ts`). Migration nova: mudar o schema e rodar
  `powershell -NoProfile -File scripts\db-generate.ps1 -Name <nome>` (nunca editar `_journal.json`). Coluna obrigatória
  em tabela que já tem dados: editar o SQL gerado para entrar vazia, preencher e só então `SET NOT NULL`, como em
  `0001_setores.sql`. Scripts `.ps1` só
  em ASCII.

## Verificar

Com o core em `../venore-docks`, sempre pelo PowerShell (no Git Bash o vitest do core falha):

```powershell
powershell -NoProfile -File scripts\verify.ps1
```

Roda os testes unitários, o `tsc` e o `eslint` do core com este repo apontado como dependência, e devolve o core ao
estado anterior no fim (`-Only tests|tsc|lint` roda uma etapa só). Os testes dos casos de uso
(`features/equipamentos.test.ts`, `features/setores.test.ts`, `features/locais.test.ts`, `features/responsaveis.test.ts`, `features/fase3.test.ts`, `features/pessoas.test.ts`) usam um banco em memória (`tests/support/fake-world.ts`): cobrem as regras, não a
concorrência nem o SQL.

## Versão

`package.json#version` = `manifest.ts#version` = tag `vX.Y.Z`. O workflow `tag-release` cria a tag quando a versão nova
chega no `main`. O core passa a usar a versão nova com a skill `bump-plugin` do core. O repo precisa ser **público**.
