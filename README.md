# Patrimônio (plugin do Venore Docks)

Os equipamentos da instituição, cada um com uma etiqueta QR. Quem está na sala aponta o celular para a etiqueta e cai
na ficha do equipamento, com o histórico do que já foi feito nele. Se a etiqueta ainda não identifica nada, a mesma
leitura leva ao cadastro.

Esta é a fase **0.1: Equipamentos**. O módulo **Almoxarifado** (materiais, entradas, retiradas por setor) entra na 0.2,
no mesmo plugin; a ligação com o Colabora (bloco "Equipamento" dentro do chamado) vem depois.

## O que tem

- **Etiquetas**: lotes de etiquetas livres para imprimir e colar. O QR leva só o endereço `<portal>/q/<código>`; o
  código de 6 caracteres também pode ser digitado em **Ler etiqueta**.
- **Equipamentos**: cadastro, lista com busca e filtros, ficha, correção do cadastro.
- **Intervenção**: o que foi feito, como o equipamento ficou e, em categoria que controla lâmpada, as horas dela.
- **Local e situação**: cada mudança é um registro. "Baixado" exige motivo; o equipamento sai da lista do dia a dia e
  continua consultável no filtro Baixados.
- **Histórico que não se apaga**: erro se desfaz com estorno, que é outro registro.
- **Administração** (`/admin/patrimonio`): locais e categorias.

## Quem vê o quê

As permissões são do RBAC do core; os papéis das equipes se montam em `/admin/rbac`.

| Permissão | Dá |
|---|---|
| `patrimonio.ativos.ver` | lista, ficha e histórico dos equipamentos |
| `patrimonio.ativos.cadastrar` | cadastrar, corrigir o cadastro, ligar etiqueta |
| `patrimonio.ativos.intervir` | registrar intervenção e estorná-la |
| `patrimonio.ativos.mover` | mudar local e situação (inclusive dar baixa) e estornar |
| `patrimonio.custos.ver` | ver e informar valores (compra, mão de obra) |
| `patrimonio.etiquetas.gerar` | gerar e imprimir lotes de etiquetas |
| `patrimonio.settings.manage` | administrar locais e categorias |

Papéis sugeridos: **TI** = ver, cadastrar, intervir, mover, gerar etiquetas (sem valores). **Gestor geral** = tudo.
Quem não tem nenhuma permissão do plugin recebe "não encontrado" em todas as telas. Quem lê uma etiqueta de um módulo
que não é o seu fica sabendo só que ela é de outro setor.

## Endereços

| Endereço | Tela |
|---|---|
| `/q/:codigo` | o que a etiqueta lida abre (ficha, cadastro ou aviso) |
| `/patrimonio` | início: o que pede atenção e a atividade recente |
| `/patrimonio/ler` | digitar o código de uma etiqueta |
| `/patrimonio/equipamentos` | lista (`?busca=`, `?local=`, `?filtro=`) |
| `/patrimonio/equipamentos/novo` | cadastro (`?etiqueta=` quando veio de uma leitura) |
| `/patrimonio/equipamentos/:assetId` | ficha |
| `/patrimonio/equipamentos/:assetId/intervencao` | registrar intervenção |
| `/patrimonio/equipamentos/:assetId/editar` | corrigir cadastro |
| `/patrimonio/etiquetas` e `/patrimonio/etiquetas/:lote` | lotes de etiquetas |
| `/ext/patrimonio/etiquetas/:lote` | folha de impressão (sem a casca do portal) |
| `/admin/patrimonio` | locais e categorias |

Não há item no menu principal do portal: o link `/patrimonio` é dado a quem usa.

## Instalar

No core, como os outros plugins: dependência `@venore/plugin-fem-patrimonio` por tag no `package.json`, registros
regenerados e o plugin ativado em `/admin/plugins`. O core aplica a migration (schema `patrimonio`) ao instalar.
Depois: cadastrar locais e categorias em `/admin/patrimonio` e dar as permissões às equipes.

O QR usa o endereço do portal: `SITE_URL` do core, ou o endereço da própria requisição quando ela não está definida.

## Desenvolvimento

Ver `CLAUDE.md`.
