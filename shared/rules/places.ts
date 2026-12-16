// Locais da instituição: FEM > Unidade > Bloco/área > Sala. Puro.
//
// A unidade e o bloco são opcionais (um local pode ficar direto em FEM, ou numa unidade sem bloco), mas são escolhidos
// de listas: ninguém digita "Bloco A" de novo em cada local. Para comparar nomes usa-se a CHAVE (`placeKey`): sem
// acento, minúscula, espaços colapsados, zeros à esquerda fora e abreviações comuns por extenso. "Sala 01", "sl. 1" e
// "SALA 1" têm a mesma chave e não podem existir duas vezes no mesmo lugar.

/** Raiz fixa da hierarquia: a instituição. Não é uma linha do banco. */
export const ROOT_PLACE_NAME = "FEM";

// Abreviação (já sem acento e minúscula) → palavra por extenso. A abreviação vale com ou sem ponto.
const ABBREVIATIONS: Record<string, string> = {
  sl: "sala",
  lab: "laboratorio",
  labs: "laboratorio",
  bl: "bloco",
  blc: "bloco",
  dep: "deposito",
  sec: "secretaria",
  adm: "administrativo",
  admin: "administrativo",
  aud: "auditorio",
  bib: "biblioteca",
  coord: "coordenacao",
};

/** Chave para comparar nomes de lugares. "Lab. de Informática 01" → "laboratorio de informatica 1". */
export function placeKey(value: unknown): string {
  const plain = String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // número colado na palavra vira palavra separada: "sala01" → "sala 01", "1a" → "1 a"
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    // pontuação vira espaço (o ponto da abreviação some aqui)
    .replace(/[^a-z0-9]+/g, " ");
  return plain
    .split(" ")
    .filter(Boolean)
    .map((word) => (/^\d+$/.test(word) ? String(Number.parseInt(word, 10)) : (ABBREVIATIONS[word] ?? word)))
    .join(" ");
}

/** Nome para mostrar: espaços repetidos viram um, sem espaços nas pontas. */
export function cleanPlaceName(value: unknown, max = 80): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** "Colégio Erasto · Bloco A · Sala 204". A raiz (FEM) não aparece; um local sem unidade nem bloco é só o nome. */
export function placeLabel(place: { unitName?: string | null; areaName?: string | null; name: string }): string {
  return [place.unitName, place.areaName, place.name].filter((part) => part && part.trim()).join(" · ");
}

/** Onde fica um bloco ou um local, para a chave única: a unidade (vazio = direto em FEM) e o bloco. */
export function areaScope(unitId: string | null): string {
  return unitId ?? "";
}

export function locationScope(unitId: string | null, areaId: string | null): string {
  return `${unitId ?? ""}/${areaId ?? ""}`;
}

/** Distância de edição (Levenshtein), para "parecido" com erro de digitação. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

export type PlaceCandidate = { id: string; name: string; label: string; active: boolean };

/**
 * Lugares parecidos com o que está sendo digitado, do mais para o menos parecido: mesma chave, um contém o outro, ou
 * diferença de até 2 letras (erro de digitação). Só os ativos. A tela mostra "Já existe: ... Usar este?".
 */
export function similarPlaces<T extends PlaceCandidate>(typed: string, candidates: readonly T[], limit = 3): T[] {
  const key = placeKey(typed);
  if (key.length < 2) return [];
  const scored: { candidate: T; score: number }[] = [];
  for (const candidate of candidates) {
    if (!candidate.active) continue;
    const other = placeKey(candidate.name);
    let score: number | null = null;
    if (other === key) score = 0;
    else if (other.includes(key) || key.includes(other)) score = 1;
    else {
      const distance = editDistance(key, other);
      if (distance <= Math.min(2, Math.floor(Math.max(key.length, other.length) / 4))) score = 1 + distance;
    }
    if (score !== null) scored.push({ candidate, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.candidate.label.localeCompare(b.candidate.label, "pt-BR"))
    .slice(0, limit)
    .map((item) => item.candidate);
}
