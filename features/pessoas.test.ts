import { describe, expect, it, vi } from "vitest";
import { PEOPLE_LIMIT, searchPeople, type SearchPortalUsers } from "./search-people/service";

// Busca de pessoas do portal por nome ou e-mail (campo de escolher pessoa das telas de administração).

const DANIELS = [
  { email: "Daniel.Souza@escola.test", name: "Daniel Souza" },
  { email: "daniela@escola.test", name: null },
  { email: "daniel.souza@escola.test", name: "Daniel Souza (repetido)" },
];

describe("busca de pessoas", () => {
  it("menos de duas letras não procura nada", async () => {
    const search = vi.fn<SearchPortalUsers>(async () => DANIELS);
    expect(await searchPeople("d", search)).toEqual({ success: true, data: [] });
    expect(await searchPeople("  ", search)).toEqual({ success: true, data: [] });
    expect(await searchPeople(undefined, search)).toEqual({ success: true, data: [] });
    expect(search).not.toHaveBeenCalled();
  });

  it("devolve e-mail em minúsculas, nome (ou o e-mail, sem nome) e sem repetir a mesma conta", async () => {
    const search = vi.fn<SearchPortalUsers>(async () => DANIELS);
    const result = await searchPeople("  Daniel ", search);
    expect(search).toHaveBeenCalledWith("Daniel", PEOPLE_LIMIT);
    expect(result).toEqual({
      success: true,
      data: [
        { email: "daniel.souza@escola.test", name: "Daniel Souza" },
        { email: "daniela@escola.test", name: "daniela@escola.test" },
      ],
    });
  });

  it("limita o tamanho do que é procurado", async () => {
    const search = vi.fn<SearchPortalUsers>(async () => []);
    await searchPeople("a".repeat(500), search);
    expect(String(search.mock.calls[0][0]).length).toBe(60);
  });
});
