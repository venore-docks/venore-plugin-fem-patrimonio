# Changelog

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
