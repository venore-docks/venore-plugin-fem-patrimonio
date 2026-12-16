# Patrimônio (plugin do Venore Docks)

O patrimônio da instituição, dividido por **setor**. A administração do portal cria os setores (Almoxarifado,
Tecnologia, Impressoras, Editora...), escolhe os **recursos** de cada um e define quem os administra. Daí em diante o
setor é de quem o administra: inclui os agentes, libera o que cada um faz e acompanha os relatórios.

Cada setor só enxerga o que é dele. Só entra em `/patrimonio` quem é administrador ou agente de algum setor.

## Recursos de um setor

O setor liga só o que usa. Um almoxarifado liga Estoque; a TI liga Equipamentos, Manutenção, Etiquetas; uma biblioteca
de equipamentos liga Empréstimos; a editora controla as tiragens no Estoque.

| Recurso | O que dá ao setor |
|---|---|
| **Equipamentos** | bens com número de patrimônio: cadastro, lista com busca e filtros, ficha, local, situação, baixa, histórico |
| **Manutenção** | registrar intervenções (corretiva, preventiva, troca de peça, limpeza, instalação) na ficha |
| **Empréstimos** | emprestar com prazo, receber de volta, aviso de atraso, filtro "Emprestados" |
| **Horas de lâmpada** | categorias que controlam horas e vida útil (projetores), com aviso perto do fim |
| **Termo de responsabilidade** | o responsável por um equipamento lê e aceita o termo em Meus equipamentos |
| **Chamados (Colabora)** | quem abre um chamado no Colabora lê a etiqueta e inclui o equipamento; a ficha lista os chamados dele |
| **Etiquetas QR** | lotes de etiquetas para imprimir e colar; o QR abre a ficha ou o cadastro |
| **Estoque** | itens contados por quantidade: entrada, saída, ajuste de contagem, estoque mínimo |
| **Valores** | preço de compra, mão de obra e custo do estoque |

Manutenção, Empréstimos, Horas de lâmpada, Termo de responsabilidade, Chamados e Etiquetas dependem de Equipamentos. Desligar um recurso esconde as telas
dele; os dados continuam guardados.

**Histórico que não se apaga**, em equipamentos e em estoque: erro se desfaz com estorno, que é outro registro.

## Quem pode o quê

| Quem | Onde é definido | Pode |
|---|---|---|
| **Quem vê o menu** | RBAC do core: `patrimonio.menu` | o item "Patrimônio" no menu do portal. Só o item: sem vínculo com um setor, `/patrimonio` responde "não encontrado". |
| **Administração do portal** | RBAC do core: `patrimonio.settings.manage` | `/admin/patrimonio`: criar setores, escolher recursos, definir os administradores e as cores dos selos. **Não** dá acesso a `/patrimonio`. |
| **Responsável por equipamentos** | RBAC do core: `patrimonio.meus-equipamentos` | `/patrimonio/meus`: só o que está sob a responsabilidade da própria pessoa (ou de uma equipe dela), sem valores, e o aceite do termo. Não precisa atuar num setor. |
| **Administrador de locais** | `/admin/patrimonio` | `/patrimonio/locais`: unidades, blocos, locais e mescla de locais duplicados; e as equipes |
| **Administrador do setor** | `/admin/patrimonio` (um setor pode ter vários) | tudo que o setor tem, mais **Gestão** (agentes, categorias e os campos extras de cada uma), **Relatórios**, importar planilha, criar e corrigir locais e cuidar das equipes |
| **Agente do setor** | pelo administrador do setor, em Gestão | consulta o setor; o resto é liberado pessoa a pessoa |

Liberações de um agente (só aparecem as que fazem sentido para os recursos do setor): cadastrar e corrigir, registrar
intervenções, mudar local e situação, emprestar e receber devolução, lançar estoque, gerar etiquetas, ver e informar
valores.

Os **locais** são uma lista só para a instituição, em FEM > Unidade > Bloco > Sala (unidade e bloco opcionais,
escolhidos de listas). Nomes são comparados sem acento, zeros à esquerda e abreviações, e não se repetem no mesmo
lugar. As **equipes** também são uma lista só (`/patrimonio/equipes`): respondem junto por equipamentos de qualquer
setor. As **categorias** são de cada setor, cada uma com os campos extras que o cadastro dela pede. Quem lê uma etiqueta de um setor em que não atua fica sabendo só o nome do setor.

Cada equipamento tem dois códigos, mostrados em selos: a **etiqueta** QR (`PRJ AAC`: o prefixo de 3 letras que o administrador do setor deu à categoria e a
sequência), que é o que o atendimento usa, e o **número de patrimônio** (6 dígitos, `004 512`). Os dois se corrigem em **Editar**, no topo da
ficha; a troca de etiqueta solta a antiga (volta a ficar livre) e fica no histórico.

## Endereços

| Endereço | Tela |
|---|---|
| `/admin/patrimonio` | setores, recursos, administradores, administradores de locais, as cores dos selos (etiqueta e patrimônio) e a logo na etiqueta impressa |
| `/patrimonio/locais` | locais da instituição, unidades, blocos e mesclas |
| `/patrimonio/equipes` | equipes da instituição e as pessoas de cada uma |
| `/patrimonio/fornecedores` | fornecedores e assistências da instituição |
| `/patrimonio/meus` | Meus equipamentos (permissão `patrimonio.meus-equipamentos`) |
| `/patrimonio` | os setores da pessoa (com um só, vai direto para ele) |
| `/patrimonio/:setor` | início do setor: o que pede atenção |
| `/patrimonio/:setor/equipamentos` | lista (`?busca=`, `?local=`, `?filtro=`), `/novo`, `/importar` (planilha, só o administrador), `/:assetId`, `/:assetId/intervencao`, `/:assetId/editar` |
| `/patrimonio/:setor/conferencia` e `/:inventoryId` | conferência (inventário) de um local: o que falta, o que foi encontrado e o que está fora do lugar |
| `/patrimonio/:setor/estoque` | lista (`?busca=`, `?filtro=`), `/novo`, `/:itemId`, `/:itemId/editar` |
| `/patrimonio/:setor/etiquetas` e `/:lote` | lotes de etiquetas |
| `/patrimonio/:setor/ler` | ler a etiqueta com a câmera ou digitar o código (também a etiqueta patrimonial antiga) |
| `/patrimonio/:setor/relatorios` | relatório do setor (`?dias=30|90|365`), só o administrador |
| `/patrimonio/:setor/gestao` | agentes e categorias, só o administrador |
| `/q/:codigo` | o que a etiqueta lida abre (ficha, cadastro ou aviso) |
| `/ext/patrimonio/etiquetas/:lote` | folha de impressão em milímetros, com modelos e a logo do portal (sem a casca do portal) |
| `/ext/patrimonio/etiqueta/:assetId` | a etiqueta de um equipamento só, para reimprimir |

Item no menu do portal: criar no editor de menus do CMS um item do tipo rota, `/patrimonio`, exigindo a permissão
`patrimonio.menu`, e dar essa permissão (num papel em `/admin/rbac`) a quem atua em algum setor.

## Instalar

No core, como os outros plugins: dependência `@venore/plugin-fem-patrimonio` por tag no `package.json`, registros
regenerados e o plugin ativado em `/admin/plugins`. O core aplica as migrations (schema `patrimonio`) ao instalar.
Depois: dar `patrimonio.settings.manage` a quem vai criar os setores, criar os setores em `/admin/patrimonio`,
incluir o administrador de cada um e, se quiser o item no menu, dar `patrimonio.menu` a quem usa. Para a tela Meus
equipamentos, dar `patrimonio.meus-equipamentos` aos colaboradores que respondem por equipamentos (e, se eles não
atuam em setor, um item de menu para `/patrimonio/meus`).

**Vindo da 0.1.0:** os equipamentos, categorias e etiquetas que já existiam passam para um setor "Tecnologia", criado
pela migration, **sem administrador**. As permissões antigas (`patrimonio.ativos.*`, `patrimonio.custos.ver`,
`patrimonio.etiquetas.gerar`) deixam de existir: ninguém entra em `/patrimonio` até ser incluído num setor.

O QR usa o endereço do portal: `SITE_URL` do core, ou o endereço da própria requisição quando ela não está definida.

## Ainda não tem

Anexos (nota fiscal, laudo, foto: o armazenamento do core só restringe arquivo por permissão do RBAC, não por
setor), etiqueta QR para item de estoque, medidor genérico de uso (contador de páginas de impressora), manutenção
preventiva agendada, transferência de equipamento entre setores e depreciação.

## Ligação com o Colabora

O Colabora é dependência opcional. Com os dois ativos: em `/admin/colabora`, o setor de lá liga "Pedir o
equipamento na abertura"; em `/admin/patrimonio`, o setor daqui liga o recurso "Chamados (Colabora)". Quem abre o
chamado lê o QR (ou digita o código) e o equipamento vai escrito no pedido, aparece na tela do chamado e o chamado
aparece na ficha do equipamento. Os dois plugins não importam um do outro: falam pelo barrel
(`importActivePluginBarrel`), com tipos estruturais (`shared/colabora-bridge.ts` aqui,
`shared/patrimonio-bridge.ts` lá).

## Desenvolvimento

Ver `CLAUDE.md`.
