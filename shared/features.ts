// Recursos de um setor e liberações de um agente. Puro: servidor e navegador.
//
// O Patrimônio é dividido em SETORES (Tecnologia, Almoxarifado, Impressoras, Editora...). Cada setor liga os recursos
// de que precisa; dentro do setor, o administrador pode tudo e cada agente recebe as liberações que o administrador
// marcar. O que a pessoa pode fazer = recurso ligado no setor E (ser administrador OU ter a liberação).

export const SECTOR_FEATURES = ["assets", "maintenance", "loans", "lamp_hours", "responsibility_term", "tickets", "stock", "labels", "costs"] as const;
export type SectorFeature = (typeof SECTOR_FEATURES)[number];

export const FEATURE_INFO: Record<SectorFeature, { label: string; description: string; requires?: SectorFeature }> = {
  assets: { label: "Equipamentos", description: "Bens acompanhados um a um: número de patrimônio, ficha, local, situação e histórico." },
  maintenance: { label: "Manutenção", description: "Intervenções em equipamentos: o que foi feito e como o equipamento ficou.", requires: "assets" },
  loans: { label: "Empréstimos", description: "Emprestar um equipamento a uma pessoa, com data de devolução e aviso de atraso.", requires: "assets" },
  lamp_hours: { label: "Horas de lâmpada", description: "Categorias que controlam as horas de uso da lâmpada (projetores), com aviso perto do fim.", requires: "assets" },
  responsibility_term: {
    label: "Termo de responsabilidade",
    description: "O responsável por um equipamento confirma, em Meus equipamentos, que o recebeu e responde por ele.",
    requires: "assets",
  },
  tickets: {
    label: "Chamados (Colabora)",
    description: "Quem abre um chamado no Colabora pode ler a etiqueta de um equipamento deste setor e incluí-lo no chamado. A ficha mostra os chamados do equipamento.",
    requires: "assets",
  },
  stock: { label: "Estoque", description: "Itens contados por quantidade (materiais, suprimentos, livros): entradas, saídas, ajustes e estoque mínimo." },
  labels: { label: "Etiquetas QR", description: "Lotes de etiquetas para colar nos equipamentos; a leitura abre a ficha.", requires: "assets" },
  costs: { label: "Valores", description: "Valor de compra, mão de obra e custo de entrada no estoque." },
};

export function isSectorFeature(value: unknown): value is SectorFeature {
  return typeof value === "string" && (SECTOR_FEATURES as readonly string[]).includes(value);
}

/** Só recursos válidos, sem repetição, na ordem da lista, e sem os que dependem de um recurso desligado. */
export function normalizeFeatures(value: unknown): SectorFeature[] {
  const wanted = new Set(Array.isArray(value) ? value.filter(isSectorFeature) : []);
  return SECTOR_FEATURES.filter((feature) => {
    const requires = FEATURE_INFO[feature].requires;
    return wanted.has(feature) && (!requires || wanted.has(requires));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Pessoas do setor

export const MEMBER_ROLES = ["admin", "agent"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export const ROLE_LABEL: Record<MemberRole, string> = { admin: "Administrador", agent: "Agente" };

/** O que o administrador do setor libera para cada agente. Consultar o setor todo agente já pode. */
export const AGENT_GRANTS = ["register", "intervene", "move", "lend", "stock", "labels", "costs"] as const;
export type AgentGrant = (typeof AGENT_GRANTS)[number];

/** `features`: a liberação só faz sentido (e só aparece) se o setor tem ao menos um destes recursos. */
export const GRANT_INFO: Record<AgentGrant, { label: string; features: SectorFeature[] }> = {
  register: { label: "Cadastrar e corrigir", features: ["assets", "stock"] },
  intervene: { label: "Registrar intervenções", features: ["maintenance"] },
  move: { label: "Mudar local e situação (inclui dar baixa)", features: ["assets"] },
  lend: { label: "Emprestar e receber devolução", features: ["loans"] },
  stock: { label: "Lançar entradas, saídas e ajustes de estoque", features: ["stock"] },
  labels: { label: "Gerar e imprimir etiquetas", features: ["labels"] },
  costs: { label: "Ver e informar valores", features: ["costs"] },
};

export function isAgentGrant(value: unknown): value is AgentGrant {
  return typeof value === "string" && (AGENT_GRANTS as readonly string[]).includes(value);
}

export function normalizeGrants(value: unknown): AgentGrant[] {
  const wanted = new Set(Array.isArray(value) ? value.filter(isAgentGrant) : []);
  return AGENT_GRANTS.filter((grant) => wanted.has(grant));
}

/** Liberações que existem num setor com estes recursos. */
export function grantsFor(features: readonly SectorFeature[]): AgentGrant[] {
  return AGENT_GRANTS.filter((grant) => GRANT_INFO[grant].features.some((feature) => features.includes(feature)));
}

// ---------------------------------------------------------------------------------------------------------------
// O que a pessoa pode fazer num setor

export type Capabilities = {
  viewAssets: boolean;
  registerAssets: boolean;
  intervene: boolean;
  move: boolean;
  lend: boolean;
  viewStock: boolean;
  registerStock: boolean;
  moveStock: boolean;
  generateLabels: boolean;
  viewCosts: boolean;
  /** Administrador do setor: agentes, categorias, locais e relatórios. */
  manageSector: boolean;
};
export type Capability = keyof Capabilities;

export function capabilitiesFor(features: readonly SectorFeature[], role: MemberRole, grants: readonly AgentGrant[]): Capabilities {
  const has = (feature: SectorFeature) => features.includes(feature);
  const allowed = (grant: AgentGrant) => role === "admin" || grants.includes(grant);
  return {
    viewAssets: has("assets"),
    registerAssets: has("assets") && allowed("register"),
    intervene: has("assets") && has("maintenance") && allowed("intervene"),
    move: has("assets") && allowed("move"),
    lend: has("assets") && has("loans") && allowed("lend"),
    viewStock: has("stock"),
    registerStock: has("stock") && allowed("register"),
    moveStock: has("stock") && allowed("stock"),
    generateLabels: has("assets") && has("labels") && allowed("labels"),
    viewCosts: has("costs") && allowed("costs"),
    manageSector: role === "admin",
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Endereço do setor

/** "Tecnologia da Informação" → "tecnologia-da-informacao". Vazio se o nome não tem letra nem número. */
export function sectorSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}
