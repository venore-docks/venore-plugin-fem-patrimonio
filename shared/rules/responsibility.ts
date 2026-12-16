// Termo de responsabilidade (recurso `responsibility_term` do setor). Puro.
//
// O responsável por um equipamento (a pessoa, ou alguém da equipe responsável) confirma em "Meus equipamentos" que o
// recebeu. O aceite é um registro que só se insere, com o texto que a pessoa leu. Vale enquanto o responsável não
// muda: `assets.responsible_since` anda junto com o responsável e a equipe, e um aceite anterior a ele não conta.

export function termText(asset: { assetNumber: string; name: string; sectorName: string }): string {
  return `Declaro que recebi o equipamento ${asset.assetNumber} (${asset.name}), do setor ${asset.sectorName}, em condições de uso, e que respondo por sua guarda e conservação enquanto estiver sob minha responsabilidade. Comunico ao setor qualquer defeito, dano, perda ou mudança de local.`;
}

/** O aceite ainda vale para o responsável atual? */
export function acceptanceValid(acceptedAt: Date | null | undefined, responsibleSince: Date | null | undefined): boolean {
  if (!acceptedAt) return false;
  return !responsibleSince || acceptedAt.getTime() >= responsibleSince.getTime();
}
