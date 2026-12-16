# Changelog

## v0.8.6

- **Folha de impressão nova**: barra no alto com "Baixar PDF" e "Imprimir" (e o resumo: etiquetas, folhas, setor),
  ajustes à esquerda e a prévia em papel branco à direita, uma folha por vez, encolhida para caber (a etiqueta de rolo
  aparece ampliada). Abre na mesma aba, com "Voltar ao lote" / "Voltar ao equipamento".
- **Começar na etiqueta**: na folha já usada em parte, clica-se na primeira posição livre num mapa da folha.
- **Folha A4 ou rolo térmico**: a escolha fica no alto dos ajustes. No rolo, o PDF tem uma página por etiqueta, no
  tamanho dela (50 × 30 ou 60 × 40 mm), e a prévia mostra as etiquetas lado a lado.
- **Papel para cortar com marcas de corte**: dois modelos novos de papel adesivo inteiro (27 de 50 × 30 mm e 18 de
  60 × 40 mm), com marcas de corte na margem, fora das etiquetas e longe da beira do papel, alinhadas a cada linha de
  corte. As folhas picotadas continuam sem marcas.

## v0.8.5

- **Telas com a mesma largura de menu**: as abas do setor ficam sempre na largura cheia; nas telas curtas (Ler
  etiqueta, formulários) só o conteúdo estreita.
- **PDF A4 das etiquetas**: a folha de impressão baixa um PDF já no papel do modelo, com várias etiquetas por folha
  (o padrão passou a ser A4 com 24 etiquetas de 70 × 37 mm; os rolos térmicos continuam na lista). "Imprimir pelo
  navegador" segue como alternativa.
- **Lote de até 240 etiquetas** (10 folhas A4), em vez de 60.

## v0.8.4

- **Apagar etiquetas**: na página do lote, o administrador do setor apaga as etiquetas livres ("Apagar lote" quando
  todas estão livres, "Apagar livres" quando algumas já estão em equipamentos), com diálogo de confirmação. Fica a
  etiqueta que já passou por um equipamento. Sem nenhuma etiqueta, o lote some, e a categoria volta a poder trocar
  o prefixo ou ser apagada.

## v0.8.3

- **Menu sem barra de rolagem**: as abas do Patrimônio quebram em outra linha quando não cabem.
- **Apagar local sempre à vista**: no local com equipamentos ou estoque, o diálogo explica por que não dá para apagar
  e o que fazer (desativar, mesclar ou apagar antes os cadastros de teste).

## v0.8.2

- **Locais e Fornecedores no menu**: viraram abas do Patrimônio (para administradores de setor e de locais); a tela
  continua com as abas do setor.
- **Apagar categorias, unidades, blocos, locais e fornecedores**: botão "Apagar" ao lado de "Desativar", com diálogo
  de confirmação. Só apaga o que nunca foi usado; se já foi, o aviso diz onde (equipamentos, histórico…) e sugere
  desativar.

## v0.8.1

- **Entrada do Patrimônio mais simples**: quem atua em um setor só entra direto nele; com mais de um, a entrada
  mostra apenas os setores da pessoa. Locais e fornecedores saíram da entrada e ficam na Gestão do setor (quem
  administra os locais sem administrar o setor tem um atalho ao lado do nome do setor).
- **Meus equipamentos só quando há algum**: uma linha discreta, na entrada e no início do setor, aparece só para quem
  tem equipamento sob a sua responsabilidade.
- **Equipes saem de uso**: sem link na entrada nem nos locais; o campo "Equipe responsável" só aparece no equipamento
  que ainda tem uma equipe gravada, para poder tirá-la.

## v0.8.0

- **Logo da etiqueta enviada no admin**: em `/admin/patrimonio` › "Etiqueta impressa", envie (ou escolha da
  biblioteca de mídia) a imagem que sai na etiqueta. Sem imagem, continua valendo a logo da marca do portal.
- **Dar baixa à vista na ficha**: botão "Dar baixa" com diálogo que pede o motivo (antes ficava em Mais ações ›
  Mudar situação). Continua desfazível.
- **Apagar equipamento**: só o administrador do setor, para cadastro errado ou de teste. O diálogo pede o número de
  patrimônio digitado; o equipamento some com o histórico, e a etiqueta e o número ficam livres para reuso.

## v0.7.0

- **Etiqueta com prefixo da categoria, em sequência**: o código deixa de ser sorteado. Cada categoria ganha um
  **prefixo de 3 letras**, definido pelo administrador do setor em Gestão › Categorias (nada vem pronto no código:
  "PRJ" é só um exemplo). O lote é gerado para uma categoria e sai em ordem (`PRJ AAA`, `PRJ AAC`, `PRJ AAD`…),
  continuando de onde o lote anterior parou. O prefixo é único na instituição e não muda depois do primeiro lote
  (as etiquetas já estão impressas). Categoria sem prefixo não gera etiqueta.
- **A etiqueta diz o que o item é**: etiqueta de um lote de categoria só se liga a equipamento dessa categoria; ao
  ler a etiqueta para cadastrar, a categoria já vem escolhida; para mudar a categoria de um equipamento é preciso
  trocar também a etiqueta. As etiquetas antigas (sorteadas) continuam valendo, para qualquer categoria do setor.
- **Etiqueta impressa no desenho novo**: QR à esquerda; à direita, a logo, o código, um fio, o setor e o número de
  patrimônio (`Pat. 004 512`) quando a etiqueta já é de um equipamento. Texto comprido é apertado para caber, não
  cortado.
- **Imprimir a etiqueta de um equipamento** pela ficha (link "Imprimir" ao lado do selo da etiqueta): mesmo código e
  QR, texto com os dados de agora. A folha tem o campo "Etiquetas já usadas da folha", para aproveitar folha A4
  começada.
- **Logo na etiqueta é decisão da instituição**: `/admin/patrimonio` › "Etiqueta impressa" liga ou desliga a logo
  da marca do portal. Na folha, quem imprime escolhe só o modelo, logo em preto, uma linha extra e as etiquetas já
  usadas.
- Código da etiqueta mostrado em dois grupos (`PRJ AAC`, `EVC DP3`); selos menores nas listas.
- Migration `0007_etiquetas_por_categoria`: `asset_categories.label_prefix`, `label_batches.category_id` e
  `display_settings.label_logo` (aditiva).

## v0.6.0

- **Número de patrimônio no formato da instituição**: 6 dígitos, mostrados como `000 000`. O que se digita com
  espaço, ponto ou hífen ("004 512", "004.512") é guardado só com os dígitos (`004512`); a busca, a leitura e o
  chamado acham com ou sem o espaço. Números antigos em outro formato ("PAT-1004") continuam como estão e podem ser
  corrigidos em **Editar**.
- **Código da etiqueta sem hífen**: aparece com as 6 letras juntas (`EVCDP3`). A digitação com hífen continua aceita.
- **Editar o cadastro à vista**: o botão **Editar** fica no topo da ficha (antes estava escondido em "Mais ações").
  A edição corrige também o número de patrimônio e **troca a etiqueta** por outra livre do setor: a antiga volta a
  ficar livre e o histórico registra de qual para qual. Ler uma etiqueta pela câmera em equipamento que já tem
  etiqueta continua não trocando nada.
- **Selos dos códigos**: nas listas (equipamentos, pedem atenção, atividade recente, Meus equipamentos) e na ficha,
  a etiqueta e o número de patrimônio aparecem cada um num selo, a etiqueta primeiro (é o código do atendimento).
  A cor de cada selo é escolhida em `/admin/patrimonio` ("Códigos do equipamento"), entre tons do tema.
- Equipes: o cartão diz "Responde por N equipamentos" (conta os equipamentos de que a equipe é responsável, não os
  do setor).
- Migration `0006_cores_dos_selos`: só cria a tabela `display_settings` (aditiva).

## v0.5.2

- **Escolher pessoa pelo nome**: onde antes era preciso digitar o e-mail (equipes, agentes do setor, administradores de
  setor e de locais, e o responsável do equipamento), agora basta digitar parte do nome: a lista de contas do portal
  aparece enquanto se digita ("Daniel..." já mostra quem é Daniel). Quem já está na lista não reaparece; um e-mail
  inteiro digitado continua valendo. A busca só responde para quem administra o Patrimônio, administra locais ou atua
  em algum setor. Sem migration.

## v0.5.1

- Equipamento em chamado do Colabora: a recusa agora diz o motivo. Setor sem o recurso "Chamados (Colabora)" (com o
  nome do setor e onde ligar), setor desativado e equipamento baixado têm cada um o seu texto. Sem migration.

## v0.5.0

Infraestrutura tecnológica, fase 3: manutenção com retorno previsto, compra, vínculos, conferência de local e
chamados do Colabora.

- **Manutenção com retorno previsto**: ao mudar a situação para "Em manutenção" ou "Aguardando peça", a pessoa
  informa o retorno previsto, a assistência e o que se aguarda (todos opcionais). Ficam na ficha e no histórico; o
  retorno vencido entra em **Pedem atenção**. "Atualizar manutenção" corrige esses dados sem mudar a situação
  (registro de correção). Sair da manutenção, pela situação ou por uma intervenção, limpa os dados; o estorno os
  devolve.
- **Fornecedores e assistências** (`/patrimonio/fornecedores`): lista única da instituição, cuidada por quem
  administra os locais ou algum setor. Não se apagam (são desativados).
- **Dados de compra**: fornecedor e número da nota fiscal no cadastro, na ficha, no histórico e na planilha de
  importação (colunas "Fornecedor" e "Nota fiscal"; o fornecedor é achado pelo nome, nunca criado).
- **Vínculos entre equipamentos** do mesmo setor: "faz parte de" (o monitor de uma estação) e "usado junto com".
  Um equipamento faz parte de um só; não há ciclo. O vínculo não se apaga: é desfeito e fica com quem desfez.
- **Conferência de local** (`/patrimonio/:setor/conferencia`): escolhe o local, lê as etiquetas (câmera, código ou
  marcando na lista) e vê o que falta, o que foi encontrado e o que está **fora do lugar**. A conferência não muda
  equipamento nenhum; "Trazer para este local" é a mudança de local de sempre, com registro no histórico.
  Encerrada, vira relatório e não muda mais. Uma conferência aberta por local em cada setor.
- **Chamados do Colabora** (novo recurso do setor, "Chamados (Colabora)"): quem abre um chamado no Colabora, num
  setor de lá que pede o equipamento, lê o QR da etiqueta (ou digita o código, a etiqueta antiga ou o número de
  patrimônio) e o equipamento entra no chamado. Do equipamento sai só o que o identifica (número, nome, local,
  setor). A ficha ganha a seção **Chamados**, com o estado atual e o link dos que a pessoa pode abrir no Colabora.
  O barrel passa a exportar `findTicketAsset`, `getTicketAssets`, `linkTicketAssets`, `listTicketAssets`,
  `TicketAssetScanner`, `TICKET_ASSET_READ_EVENT` e `MAX_TICKET_ASSETS`. Precisa do Colabora com o bloco
  "Equipamento" (versão seguinte à 1.51.0).
- Banco: migration `0005_fase3`, só com inclusões. Tabelas `suppliers`, `asset_links`, `inventories`,
  `inventory_items` e `asset_tickets`; em `assets`: `purchase_supplier_id`, `invoice_number`,
  `maintenance_due_on`, `maintenance_supplier_id` e `maintenance_note`. Os dados existentes não mudam.
- Endereço `fornecedores` passa a ser reservado (não pode ser endereço de setor).
- **Não entrou: anexos** (nota fiscal, laudo, foto). O armazenamento de arquivos do core só libera um arquivo
  restrito por permissão do RBAC, e o acesso do Patrimônio é por setor: do jeito que está, um arquivo de um setor
  poderia ser aberto por gente de outro. Fica para quando o core der um caminho (link assinado ou regra do plugin).

## v0.4.0

Infraestrutura tecnológica, fase 2: campos por categoria, responsável e importação por planilha.

- **Campos extras por categoria**: em Gestão, cada categoria ganha os campos que o cadastro dela pede a mais (texto,
  número, data ou lista de opções; obrigatório ou não; até 15). O cadastro e a ficha mostram os campos da categoria
  do equipamento, e a correção registra no histórico o que mudou, com o nome do campo. Tirar um campo da categoria
  não apaga o que já foi gravado.
- **Responsável**: uma pessoa com conta no portal (pelo e-mail) e/ou uma **equipe**. "Quem usa" continua como texto
  livre, para quem não tem conta. A troca fica no histórico e entra na busca da lista.
- **Equipes** (`/patrimonio/equipes`): lista única da instituição, cuidada por quem administra os locais ou algum
  setor. Não se apagam (são desativadas); tirar uma pessoa da equipe apaga o vínculo.
- **Meus equipamentos** (`/patrimonio/meus`): o que está sob a responsabilidade de quem está logado, em nome próprio
  ou por uma equipe, de todos os setores e **sem valores**. Abre com a nova permissão do RBAC
  `patrimonio.meus-equipamentos`, mesmo para quem não atua em setor algum.
- **Termo de responsabilidade** (novo recurso do setor, opcional): o responsável lê e aceita o termo em Meus
  equipamentos. O aceite é um registro que só se insere, com o texto lido; deixa de valer quando o responsável muda
  (a ficha mostra "Termo aceito em" ou "ainda não aceito").
- **Importar planilha** (`/patrimonio/:setor/equipamentos/importar`, administrador do setor): .xlsx ou .csv, até 500
  linhas. O arquivo é lido no navegador; o servidor confere tudo com as regras do cadastro e mostra a **prévia**
  (o que entra e, linha a linha, o que impede). Só então a pessoa importa: entram as linhas certas, numa transação,
  cada uma com seu registro de cadastro. Categoria, local e equipe são achados pelo nome e nunca criados pela
  planilha. Há um modelo para baixar, com os campos extras das categorias.
- Banco: migration `0004_responsaveis`, só com inclusões. Tabelas `teams`, `team_members` e
  `responsibility_acceptances`; em `assets`: `responsible_email`, `responsible_name`, `team_id`,
  `responsible_since` e `custom_values` (jsonb); em `asset_categories`: `custom_fields` (jsonb). Os dados
  existentes não mudam.
- Endereços `equipes` e `meus` passam a ser reservados (não podem ser endereço de setor).
- Usa o `fflate` do core para abrir o .xlsx (sem dependência nova).

## v0.3.0

Infraestrutura tecnológica, fase 1: locais, leitura pela câmera e etiqueta impressa.

- **Locais em hierarquia**: FEM > Unidade > Bloco/área > Sala. Unidade e bloco são escolhidos de listas (opcionais:
  um local pode ficar direto em FEM). Nova tela **`/patrimonio/locais`**, uma só para a instituição.
- **Nome comparável**: sem acento, maiúsculas, espaços repetidos e zeros à esquerda, com abreviações por extenso
  (Sl., Lab., Bl., Dep. ...). "Sala 01" e "sl. 1" no mesmo bloco não podem existir duas vezes; enquanto a pessoa
  digita, a tela mostra os parecidos ("Usar este").
- **Mescla de locais**: leva equipamentos e itens de estoque do duplicado para o local que fica, com um registro no
  histórico de cada equipamento; a origem é desativada, nunca apagada. Desfazer (pelo aviso ou pelo histórico de
  mesclas) devolve o que ainda está onde a mescla deixou. "Possíveis duplicados" aponta os que vieram de antes.
- **Administrador de locais** (novo papel, em `/admin/patrimonio`): cria unidades e blocos e mescla locais. Quem
  administra um setor cria e corrige locais. Quem só administra locais entra em `/patrimonio/locais` sem atuar num
  setor.
- **Etiqueta patrimonial antiga**: campo próprio no equipamento (único, buscável na lista) e aceito em "Ler etiqueta"
  e em `/q/<número>`.
- **Ler com a câmera**: em "Ler etiqueta", câmera traseira com o leitor do navegador (BarcodeDetector) ou, sem ele, a
  biblioteca `jsqr`; foto da etiqueta como último recurso. Aceita o endereço do QR ou o código. A câmera desliga ao
  ler, ao fechar e ao sair da tela; sem permissão, a mensagem explica e o cursor volta ao campo do código.
- **Etiqueta impressa**: folha em milímetros (`@page`) com modelos (rolos 50 × 30 e 60 × 40 mm, A4 com 24 ou 36
  etiquetas), logo da marca do portal ao lado do QR (nunca sobre), em preto, e uma linha opcional. Margem branca do QR
  de 4 módulos; a tela avisa se o QR ficar abaixo de 2 cm.
- Banco: migrations `0002_locais` (`units`, `location_areas`, `location_admins`, `location_merges`; em
  `locations`: `unit_id`, `area_id`, `scope`, `name_key`, `merged_into_id`; `assets.legacy_tag`) e
  `0003_locais_sem_area` (sai a coluna `locations.area`, que virou bloco). Os valores antigos de "bloco ou área"
  viram blocos direto em FEM; as unidades Colégio Erasto Gaertner, Faculdade Fidelis e Lar Menonita são criadas.
- Nova dependência: `jsqr`.

## v0.2.1

- Nova permissão `patrimonio.menu`: só mostra o item "Patrimônio" no menu do portal. O item é criado no editor de
  menus do CMS (tipo rota, `/patrimonio`, exigindo esta permissão). Não dá acesso às telas: em `/patrimonio` continua
  entrando só quem é administrador ou agente de algum setor.

## v0.2.0

O Patrimônio passa a ser **por setor**.

- **`/admin/patrimonio` só cria setores**: nome, recursos (Equipamentos, Manutenção, Empréstimos, Horas de lâmpada,
  Etiquetas QR, Estoque, Valores) e os administradores de cada um (vários por setor). Locais e categorias saíram daqui.
- **Acesso pelo vínculo com o setor**, não pelo RBAC: só entra em `/patrimonio` quem é administrador ou agente de
  algum setor. No RBAC do core ficou uma permissão só, `patrimonio.settings.manage` (abre `/admin/patrimonio`). As
  permissões `patrimonio.ativos.*`, `patrimonio.custos.ver` e `patrimonio.etiquetas.gerar` deixaram de existir.
- **Administrador do setor**: inclui agentes pelo e-mail, libera o que cada um faz, cuida das categorias do setor e dos
  locais (lista única da instituição) e vê os relatórios.
- **Endereços com o setor**: `/patrimonio/:setor/...`. `/patrimonio` lista os setores da pessoa. `/q/:codigo` não
  mudou: as etiquetas já impressas continuam valendo.
- **Empréstimos** (novo): emprestar com prazo, devolução, aviso de atraso, filtro "Emprestados"; não se dá baixa em
  equipamento emprestado. Estornáveis.
- **Estoque** (novo): itens por quantidade, com entrada, saída, ajuste de contagem, estoque mínimo, último custo e
  estorno. Serve ao almoxarifado e às tiragens da editora.
- **Relatórios** (novo, só o administrador do setor): situação de hoje e o que aconteceu em 30, 90 ou 365 dias.
- **Etiquetas**: o lote é do setor que o gerou; a etiqueta só identifica equipamento desse setor.
- Banco: migration `0001_setores` (`sectors`, `sector_members`, `stock_items`, `stock_movements`; `sector_id` em
  categorias, equipamentos e lotes). O que existia na 0.1.0 vai para um setor "Tecnologia" **sem administrador**:
  depois de atualizar, inclua os administradores em `/admin/patrimonio`.

## v0.1.0

Primeira versão: módulo **Equipamentos**.

- **Etiquetas QR**: lotes de etiquetas livres, com folha de impressão. O QR leva a `/q/<código>`; o código também pode
  ser digitado em "Ler etiqueta". Etiqueta livre leva ao cadastro; etiqueta em uso abre a ficha.
- **Equipamentos**: cadastro (com ou sem etiqueta), lista com busca sem acento e filtros por situação e local, ficha
  com avisos (lâmpada perto do fim, garantia vencendo) e correção do cadastro com registro do que mudou.
- **Intervenção**: tipo, descrição, situação depois e horas de lâmpada.
- **Local e situação**: mudanças registradas; "Baixado" exige motivo.
- **Estorno**: desfaz intervenção, mudança de local e de situação com outro registro. Nada se apaga.
- **Valores** (compra e mão de obra) só para quem tem `patrimonio.custos.ver`.
- **Administração** em `/admin/patrimonio`: locais e categorias.
- Banco: schema `patrimonio`, migration `0000_init`.

### Ajustes depois do teste no navegador (banco de teste)

- Ficha: a grade de dados se adapta à largura; o selo "Aguardando peça" não invade mais a coluna ao lado.
- Aviso com "Desfazer" fica 10 s na tela (o padrão sumia antes de dar tempo de tocar).
- `<select>` nativo com a mesma altura e canto do `Input` do core.
- Lista vazia diz quando só há equipamentos baixados (`retiredCount` em `listAssets`).
- Ficha sem etiqueta explica como ligar uma (ler o QR de uma etiqueta nova).
- Alvos de toque maiores em "Mais ações", no "voltar" e nos filtros da lista.
- `getAssetHandler` em `cache`: a ficha e a trilha leem o equipamento uma vez por request.
- `scripts/dev-link.ps1` e `scripts/dev-run.ps1`: sobem o core com o plugin contra um banco de teste (`.env.teste`, fora do git).
