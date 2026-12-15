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
| **Etiquetas QR** | lotes de etiquetas para imprimir e colar; o QR abre a ficha ou o cadastro |
| **Estoque** | itens contados por quantidade: entrada, saída, ajuste de contagem, estoque mínimo |
| **Valores** | preço de compra, mão de obra e custo do estoque |

Manutenção, Empréstimos, Horas de lâmpada e Etiquetas dependem de Equipamentos. Desligar um recurso esconde as telas
dele; os dados continuam guardados.

**Histórico que não se apaga**, em equipamentos e em estoque: erro se desfaz com estorno, que é outro registro.

## Quem pode o quê

| Quem | Onde é definido | Pode |
|---|---|---|
| **Quem vê o menu** | RBAC do core: `patrimonio.menu` | o item "Patrimônio" no menu do portal. Só o item: sem vínculo com um setor, `/patrimonio` responde "não encontrado". |
| **Administração do portal** | RBAC do core: `patrimonio.settings.manage` | `/admin/patrimonio`: criar setores, escolher recursos, definir os administradores. **Não** dá acesso a `/patrimonio`. |
| **Administrador do setor** | `/admin/patrimonio` (um setor pode ter vários) | tudo que o setor tem, mais **Gestão** (agentes, categorias, locais) e **Relatórios** |
| **Agente do setor** | pelo administrador do setor, em Gestão | consulta o setor; o resto é liberado pessoa a pessoa |

Liberações de um agente (só aparecem as que fazem sentido para os recursos do setor): cadastrar e corrigir, registrar
intervenções, mudar local e situação, emprestar e receber devolução, lançar estoque, gerar etiquetas, ver e informar
valores.

Os **locais** são uma lista só para a instituição (qualquer administrador de setor os cadastra); as **categorias** são
de cada setor. Quem lê uma etiqueta de um setor em que não atua fica sabendo só o nome do setor.

## Endereços

| Endereço | Tela |
|---|---|
| `/admin/patrimonio` | setores, recursos e administradores |
| `/patrimonio` | os setores da pessoa (com um só, vai direto para ele) |
| `/patrimonio/:setor` | início do setor: o que pede atenção |
| `/patrimonio/:setor/equipamentos` | lista (`?busca=`, `?local=`, `?filtro=`), `/novo`, `/:assetId`, `/:assetId/intervencao`, `/:assetId/editar` |
| `/patrimonio/:setor/estoque` | lista (`?busca=`, `?filtro=`), `/novo`, `/:itemId`, `/:itemId/editar` |
| `/patrimonio/:setor/etiquetas` e `/:lote` | lotes de etiquetas |
| `/patrimonio/:setor/ler` | digitar o código de uma etiqueta |
| `/patrimonio/:setor/relatorios` | relatório do setor (`?dias=30|90|365`), só o administrador |
| `/patrimonio/:setor/gestao` | agentes, categorias e locais, só o administrador |
| `/q/:codigo` | o que a etiqueta lida abre (ficha, cadastro ou aviso) |
| `/ext/patrimonio/etiquetas/:lote` | folha de impressão (sem a casca do portal) |

Item no menu do portal: criar no editor de menus do CMS um item do tipo rota, `/patrimonio`, exigindo a permissão
`patrimonio.menu`, e dar essa permissão (num papel em `/admin/rbac`) a quem atua em algum setor.

## Instalar

No core, como os outros plugins: dependência `@venore/plugin-fem-patrimonio` por tag no `package.json`, registros
regenerados e o plugin ativado em `/admin/plugins`. O core aplica as migrations (schema `patrimonio`) ao instalar.
Depois: dar `patrimonio.settings.manage` a quem vai criar os setores, criar os setores em `/admin/patrimonio`,
incluir o administrador de cada um e, se quiser o item no menu, dar `patrimonio.menu` a quem usa.

**Vindo da 0.1.0:** os equipamentos, categorias e etiquetas que já existiam passam para um setor "Tecnologia", criado
pela migration, **sem administrador**. As permissões antigas (`patrimonio.ativos.*`, `patrimonio.custos.ver`,
`patrimonio.etiquetas.gerar`) deixam de existir: ninguém entra em `/patrimonio` até ser incluído num setor.

O QR usa o endereço do portal: `SITE_URL` do core, ou o endereço da própria requisição quando ela não está definida.

## Ainda não tem

Etiqueta QR para item de estoque, medidor genérico de uso (contador de páginas de impressora), inventário por local,
manutenção preventiva agendada, transferência de equipamento entre setores e depreciação. A ligação com o Colabora
(bloco "Equipamento" dentro do chamado) também fica para depois.

## Desenvolvimento

Ver `CLAUDE.md`.
