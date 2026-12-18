import type {
  BibliographyInfo,
  CitationStyle,
  FootnoteEntry,
  UploadedPaper,
} from "./types";

export const CITATION_STYLE_OPTIONS: Array<{
  value: CitationStyle;
  label: string;
}> = [
  { value: "korean", label: "국문 일반 학술" },
  { value: "apa", label: "APA" },
  { value: "chicago", label: "Chicago" },
];

export function getPrintedPage(pdfPage: number, startPage: number): number {
  const safeStart = Number.isFinite(startPage)
    ? Math.max(1, Math.floor(startPage))
    : 1;
  return pdfPage + (safeStart - 1);
}

function hasKorean(text: string): boolean {
  return /[가-힣]/.test(text);
}

function ensurePeriod(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (/[.?!。！？]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

export function resolveFootnoteMeta(
  entry: FootnoteEntry,
  papers: UploadedPaper[]
): { bibliography: BibliographyInfo; printedPage: number } {
  const livePaper = papers.find((p) => p.id === entry.paperId);
  const bibliography = livePaper
    ? livePaper.bibliography
    : entry.fallbackBibliography;
  const startPage = livePaper ? livePaper.startPage : entry.fallbackStartPage;
  const printedPage = getPrintedPage(entry.pdfPage, startPage);

  return { bibliography, printedPage };
}

export function formatFullFootnote(
  number: number,
  bib: BibliographyInfo,
  printedPage: number,
  style: CitationStyle
): string {
  const author = bib.author.trim();
  const title = bib.title.trim() || "제목 미상";
  const journal = bib.journal.trim();
  const year = bib.year.trim();

  if (style === "apa") {
    const leadParts: string[] = [];
    if (author) leadParts.push(author);
    if (year) leadParts.push(`(${year})`);
    const lead = leadParts.join(" ");

    const segments: string[] = [];
    if (lead) segments.push(ensurePeriod(lead));
    segments.push(ensurePeriod(title));
    if (journal) {
      segments.push(`${journal.replace(/\.+$/, "")}, p. ${printedPage}.`);
    } else {
      segments.push(`p. ${printedPage}.`);
    }
    return `[${number}] ${segments.join(" ")}`;
  }

  if (style === "chicago") {
    const parts: string[] = [];
    if (author) parts.push(`${author},`);
    parts.push(`"${title},"`);

    if (journal && year) {
      parts.push(`${journal} (${year}): ${printedPage}.`);
    } else if (journal) {
      parts.push(`${journal}: ${printedPage}.`);
    } else if (year) {
      parts.push(`(${year}): ${printedPage}.`);
    } else {
      parts.push(`p. ${printedPage}.`);
    }
    return `[${number}] ${parts.join(" ")}`;
  }

  // Default: "korean" (국문 일반 학술)
  const koreanPaper = hasKorean(`${author} ${title} ${journal}`);
  const parts: string[] = [];

  if (koreanPaper) {
    if (author) parts.push(author);
    parts.push(`「${title}」`);
    if (journal) parts.push(`『${journal}』`);
    if (year) parts.push(year);
    parts.push(`p. ${printedPage}`);
    return `[${number}] ${parts.join(", ")}.`;
  }

  if (author) parts.push(author);
  parts.push(`"${title}"`);
  if (journal) parts.push(journal);
  if (year) parts.push(year);
  parts.push(`p. ${printedPage}`);
  return `[${number}] ${parts.join(", ")}.`;
}

export interface FormattedFootnoteItem {
  entry: FootnoteEntry;
  number: number;
  formatted: string;
  repeatKind: "full" | "consecutive" | "previous";
}

export function buildFormattedFootnotes(
  footnotes: FootnoteEntry[],
  papers: UploadedPaper[],
  style: CitationStyle,
  useRepeatShorthand: boolean
): FormattedFootnoteItem[] {
  const seenPaperIds = new Set<string>();
  let prevPaperId: string | null = null;
  let prevPrintedPage: number | null = null;

  return footnotes.map((entry, idx) => {
    const number = idx + 1;
    const { bibliography, printedPage } = resolveFootnoteMeta(entry, papers);
    const author = bibliography.author.trim();
    const title = bibliography.title.trim() || "제목 미상";
    const year = bibliography.year.trim();

    let formatted: string;
    let repeatKind: "full" | "consecutive" | "previous" = "full";

    if (useRepeatShorthand && prevPaperId === entry.paperId) {
      // Consecutive citation of the same work
      repeatKind = "consecutive";
      const samePage = prevPrintedPage === printedPage;

      if (style === "korean") {
        formatted = samePage
          ? `[${number}] 같은 글.`
          : `[${number}] 같은 글, p. ${printedPage}.`;
      } else if (style === "chicago") {
        formatted = samePage
          ? `[${number}] Ibid.`
          : `[${number}] Ibid., ${printedPage}.`;
      } else {
        // APA
        formatted = samePage
          ? `[${number}] Ibid.`
          : `[${number}] Ibid., p. ${printedPage}.`;
      }
    } else if (useRepeatShorthand && seenPaperIds.has(entry.paperId)) {
      // Non-consecutive re-citation of a previously cited work
      repeatKind = "previous";

      if (style === "korean") {
        const refHead = author || `「${title}」`;
        formatted = `[${number}] ${refHead}, 앞의 글, p. ${printedPage}.`;
      } else if (style === "chicago") {
        const refHead = author || `"${title}"`;
        formatted = `[${number}] ${refHead}, op. cit., ${printedPage}.`;
      } else {
        // APA
        const refHead = author
          ? year
            ? `${author} (${year})`
            : author
          : title;
        formatted = `[${number}] ${refHead}, op. cit., p. ${printedPage}.`;
      }
    } else {
      formatted = formatFullFootnote(number, bibliography, printedPage, style);
    }

    seenPaperIds.add(entry.paperId);
    prevPaperId = entry.paperId;
    prevPrintedPage = printedPage;

    return {
      entry,
      number,
      formatted,
      repeatKind,
    };
  });
}

export function formatBibliographyText(
  bib: BibliographyInfo,
  style: CitationStyle
): string {
  const author = bib.author.trim();
  const title = bib.title.trim() || "제목 미상";
  const journal = bib.journal.trim();
  const year = bib.year.trim();

  if (style === "apa") {
    const leadParts: string[] = [];
    if (author) leadParts.push(author);
    if (year) leadParts.push(`(${year})`);
    const lead = leadParts.join(" ");

    const segments: string[] = [];
    if (lead) segments.push(ensurePeriod(lead));
    segments.push(ensurePeriod(title));
    if (journal) segments.push(ensurePeriod(journal));
    return segments.join(" ");
  }

  if (style === "chicago") {
    const segments: string[] = [];
    if (author) segments.push(ensurePeriod(author));
    segments.push(`"${ensurePeriod(title)}"`);
    if (journal && year) {
      segments.push(`${journal.replace(/\.+$/, "")} (${year}).`);
    } else if (journal) {
      segments.push(ensurePeriod(journal));
    } else if (year) {
      segments.push(`(${year}).`);
    }
    return segments.join(" ");
  }

  // Default: "korean" (국문 일반 학술)
  const koreanPaper = hasKorean(`${author} ${title} ${journal}`);
  const headParts: string[] = [];
  if (author) headParts.push(author);
  if (year) headParts.push(`(${year})`);
  const head = headParts.join(" ");

  if (koreanPaper) {
    const bodyParts: string[] = [];
    if (head) bodyParts.push(head);
    bodyParts.push(`「${title}」`);
    if (journal) bodyParts.push(`『${journal}』`);
    return `${bodyParts.join(", ")}.`;
  }

  const bodyParts: string[] = [];
  if (head) bodyParts.push(head);
  bodyParts.push(`"${title}"`);
  if (journal) bodyParts.push(journal);
  return `${bodyParts.join(", ")}.`;
}

const koCollator = new Intl.Collator("ko", {
  sensitivity: "base",
  numeric: true,
});

const enCollator = new Intl.Collator("en", {
  sensitivity: "base",
  numeric: true,
});

function getSortKey(bib: BibliographyInfo): string {
  return (bib.author.trim() || bib.title.trim() || "제목 미상").trim();
}

function getScriptBucket(text: string): number {
  const firstChar = text.trim().charAt(0);
  if (/[가-힣]/.test(firstChar)) return 0; // 가나다순 first
  if (/[A-Za-z]/.test(firstChar)) return 1; // 알파벳순 next
  return 2; // Numbers / symbols last
}

export interface BibliographyListItem {
  key: string;
  bibliography: BibliographyInfo;
  formatted: string;
}

export function buildSortedBibliography(
  footnotes: FootnoteEntry[],
  papers: UploadedPaper[],
  style: CitationStyle
): BibliographyListItem[] {
  const uniqueByPaper = new Map<string, BibliographyInfo>();

  for (const entry of footnotes) {
    if (!uniqueByPaper.has(entry.paperId)) {
      const { bibliography } = resolveFootnoteMeta(entry, papers);
      uniqueByPaper.set(entry.paperId, bibliography);
    }
  }

  const items: BibliographyListItem[] = Array.from(uniqueByPaper.entries()).map(
    ([paperId, bibliography]) => ({
      key: paperId,
      bibliography,
      formatted: formatBibliographyText(bibliography, style),
    })
  );

  items.sort((a, b) => {
    const keyA = getSortKey(a.bibliography);
    const keyB = getSortKey(b.bibliography);

    const bucketA = getScriptBucket(keyA);
    const bucketB = getScriptBucket(keyB);
    if (bucketA !== bucketB) return bucketA - bucketB;

    if (bucketA === 0) {
      const cmp = koCollator.compare(keyA, keyB);
      if (cmp !== 0) return cmp;
    } else {
      const cmp = enCollator.compare(keyA, keyB);
      if (cmp !== 0) return cmp;
    }

    return koCollator.compare(a.bibliography.title, b.bibliography.title);
  });

  return items;
}
