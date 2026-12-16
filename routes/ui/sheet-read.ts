import { parseCsv } from "../../shared/rules/import";

// Lê a planilha no navegador (o arquivo não sobe: só a tabela de textos vai para o servidor). CSV: UTF-8 ou, se não
// for, Windows-1252 (o que o Excel grava no Brasil). XLSX: é um zip de XML; lê a 1ª aba com o `fflate`, carregado só
// quando preciso. Datas do Excel chegam como número de série e viram dia na regra (`parseSheetDay`).

const MAX_BYTES = 5 * 1024 * 1024;

function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function xml(bytes: Uint8Array | undefined): Document | null {
  if (!bytes) return null;
  const parsed = new DOMParser().parseFromString(new TextDecoder("utf-8").decode(bytes), "application/xml");
  return parsed.getElementsByTagName("parsererror").length > 0 ? null : parsed;
}

function textOf(node: Element): string {
  // Só os <t> que não são guia fonética (<rPh>).
  return Array.from(node.getElementsByTagName("t"))
    .filter((item) => item.parentElement?.tagName !== "rPh")
    .map((item) => item.textContent ?? "")
    .join("");
}

/** "BC12" → 54 (coluna, a partir de 0). */
function columnIndex(ref: string): number {
  let index = 0;
  for (const char of ref.replace(/[^A-Z]/gi, "").toUpperCase()) index = index * 26 + (char.charCodeAt(0) - 64);
  return index - 1;
}

async function readXlsx(bytes: Uint8Array): Promise<string[][]> {
  const { unzipSync } = await import("fflate");
  const files = unzipSync(bytes, { filter: (file) => file.name.startsWith("xl/") && file.name.endsWith(".xml") || file.name.endsWith(".rels") });
  const workbook = xml(files["xl/workbook.xml"]);
  const rels = xml(files["xl/_rels/workbook.xml.rels"]);
  const firstSheet = workbook?.getElementsByTagName("sheet")[0];
  const relId = firstSheet?.getAttribute("r:id") ?? firstSheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const target = Array.from(rels?.getElementsByTagName("Relationship") ?? []).find((item) => item.getAttribute("Id") === relId)?.getAttribute("Target");
  const path = target ? (target.startsWith("/") ? target.slice(1) : `xl/${target}`) : "xl/worksheets/sheet1.xml";
  const sheet = xml(files[path] ?? files["xl/worksheets/sheet1.xml"]);
  if (!sheet) throw new Error("Não consegui ler a primeira aba da planilha.");
  const shared = Array.from(xml(files["xl/sharedStrings.xml"])?.getElementsByTagName("si") ?? []).map(textOf);

  const table: string[][] = [];
  for (const row of Array.from(sheet.getElementsByTagName("row"))) {
    const cells: string[] = [];
    for (const cell of Array.from(row.getElementsByTagName("c"))) {
      const type = cell.getAttribute("t");
      const raw = cell.getElementsByTagName("v")[0]?.textContent ?? "";
      let value = raw;
      if (type === "s") value = shared[Number(raw)] ?? "";
      else if (type === "inlineStr") value = textOf(cell);
      else if (type === "b") value = raw === "1" ? "sim" : "não";
      // Número: tira o ruído de ponto flutuante ("1234.5600000000001").
      else if (type !== "str" && raw !== "" && Number.isFinite(Number(raw))) value = String(Number(raw));
      const column = columnIndex(cell.getAttribute("r") ?? "");
      cells[column >= 0 ? column : cells.length] = value.trim();
    }
    const filled = Array.from(cells, (value) => value ?? "");
    if (filled.some(Boolean)) table.push(filled);
  }
  return table;
}

/** A tabela do arquivo: linhas de células em texto, a 1ª é o cabeçalho. Lança erro com mensagem para a tela. */
export async function readSheetFile(file: File): Promise<string[][]> {
  if (file.size > MAX_BYTES) throw new Error("O arquivo passa de 5 MB. Divida a planilha.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) return readXlsx(bytes);
  if (/\.xls$/i.test(file.name)) throw new Error("Arquivo .xls antigo: salve como .xlsx ou .csv e envie de novo.");
  return parseCsv(decodeText(bytes));
}
