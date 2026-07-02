const ARXIV_ABS = /arxiv\.org\/abs\/([\d.]+(?:v\d+)?)/i;
const ARXIV_PDF = /arxiv\.org\/pdf\/([\d.]+(?:v\d+)?)/i;
const RAW_ID = /^[\d.]+(?:v\d+)?$/i;

export function parseArxivUrl(input: string): string | null {
  const trimmed = input.trim();
  const absMatch = trimmed.match(ARXIV_ABS);
  if (absMatch) return absMatch[1];
  const pdfMatch = trimmed.match(ARXIV_PDF);
  if (pdfMatch) return pdfMatch[1];
  if (RAW_ID.test(trimmed)) return trimmed;
  return null;
}

export interface ArxivMetadata {
  arxivId: string;
  title: string;
  authors: string[];
  abstract: string;
  pdfUrl: string;
  publishedDate: string | null;
}

function formatPublishedDate(iso: string | undefined): string | null {
  if (!iso) return null;
  const day = iso.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

export async function fetchArxivMetadata(arxivId: string): Promise<ArxivMetadata> {
  const url = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`arXiv API error: ${response.status}`);

  const xml = await response.text();
  const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/);
  if (!entryMatch) throw new Error("Paper not found on arXiv");

  const entry = entryMatch[1];
  const title = decodeXml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "Untitled");
  const abstract = decodeXml(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? "");
  const authors = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => decodeXml(m[1].trim()));
  const publishedRaw = entry.match(/<published>([\s\S]*?)<\/published>/)?.[1];

  return {
    arxivId,
    title,
    authors,
    abstract,
    pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
    publishedDate: formatPublishedDate(publishedRaw),
  };
}

function decodeXml(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}
