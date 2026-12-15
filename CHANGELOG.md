# Changelog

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
