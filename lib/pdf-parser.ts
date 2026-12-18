"use client";

import type { BibliographyInfo, PdfPageText, UploadedPaper } from "./types";

interface ExtractedLine {
  text: string;
  fontSize: number;
  y: number;
}

type PdfJsModule = typeof import("pdfjs-dist");

let pdfjsPromise: Promise<PdfJsModule> | null = null;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (typeof window === "undefined") {
    throw new Error("PDF 파싱은 브라우저 환경에서만 실행할 수 있습니다.");
  }

  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((pdfjs) => {
      // Serve worker from local /public so both local dev and Vercel deployments work reliably
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return pdfjs;
    });
  }

  return pdfjsPromise;
}

function cleanWhitespace(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function cleanFileNameToTitle(fileName: string): string {
  return cleanWhitespace(
    fileName
      .replace(/\.pdf$/i, "")
      .replace(/[_]+/g, " ")
      .replace(/\s*-\s*/g, " - ")
  );
}

function isMeaningfulMetaValue(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = cleanWhitespace(value);
  if (trimmed.length < 2) return false;

  const noisyPatterns = [
    /^untitled/i,
    /^microsoft word/i,
    /^powerpoint/i,
    /^slide\s*\d+/i,
    /^adobe\s/i,
    /^hwp/i,
    /^hancom/i,
    /^acrobat/i,
    /^pdf\s*document/i,
    /^document\d*$/i,
    /\.(docx?|hwp|pptx?|pdf|tex)$/i,
    /^[a-z0-9_-]{20,}$/i,
  ];

  return !noisyPatterns.some((pattern) => pattern.test(trimmed));
}

function extractYearFromPdfDate(rawDate: unknown): string {
  if (typeof rawDate !== "string") return "";
  const match = rawDate.match(/(?:D:)?((?:19|20)\d{2})/);
  if (!match) return "";
  const yearNum = Number(match[1]);
  const currentYear = new Date().getFullYear() + 1;
  if (yearNum >= 1950 && yearNum <= currentYear) {
    return match[1];
  }
  return "";
}

function extractYearFromText(lines: ExtractedLine[]): string {
  const currentYear = new Date().getFullYear() + 1;

  // Prefer years on citation/header/footer lines (top 8 or bottom 8 lines)
  const priorityLines = [
    ...lines.slice(0, 8),
    ...lines.slice(Math.max(8, lines.length - 8)),
  ];

  const findPlausibleYear = (text: string): string => {
    const matches = text.match(/(?:^|[^\d])((?:19[5-9]\d|20[0-3]\d))(?:[^\d]|$)/g);
    if (!matches) return "";
    for (const m of matches) {
      const digits = m.match(/((?:19|20)\d{2})/);
      if (digits) {
        const y = Number(digits[1]);
        if (y >= 1950 && y <= currentYear) {
          return digits[1];
        }
      }
    }
    return "";
  };

  for (const line of priorityLines) {
    if (/(vol\.|no\.|pp\.|issn|doi|©|copyright|학회|권|호|발행|출판|accepted|published|\(\d{4}\))/i.test(line.text)) {
      const y = findPlausibleYear(line.text);
      if (y) return y;
    }
  }

  for (const line of priorityLines) {
    const y = findPlausibleYear(line.text);
    if (y) return y;
  }

  return "";
}

function isRunningHeaderOrLabel(text: string): boolean {
  if (text.length < 3) return true;
  return /^(original article|research article|review article|article|short communication|editorial|연구논문|논문|특집|기획논문|서평|vol\.|no\.|issn|doi:|http|www\.|\d+\s*$)/i.test(
    text
  );
}

function isLikelyAffiliationOrAbstract(text: string): boolean {
  return /(university|college|institute|department|school of|laboratory|email|@|abstract|초록|요약|국문초록|keywords|주제어|키워드|대학교|대학원|연구소|연구원|교수|박사과정|석사과정|투고일|심사일|게재확정)/i.test(
    text
  );
}

function looksLikeAuthorLine(text: string): boolean {
  if (text.length < 2 || text.length > 90) return false;
  if (isLikelyAffiliationOrAbstract(text) || isRunningHeaderOrLabel(text)) return false;
  if (/[.?!。]$/.test(text) && text.length > 35) return false;

  // Explicit label like "저자: 홍길동" or "By John Smith"
  if (/^(저자|글쓴이|지은이|by)\s*[:：]?\s*/i.test(text)) return true;

  // Korean author names pattern: e.g. "홍길동", "홍길동* · 김철수**", "홍길동, 이영희"
  const koreanNamePattern = /^[가-힣]{2,4}[*†‡¹²³0-9]?(\s*[,·・/&]\s*[가-힣]{2,4}[*†‡¹²³0-9]?){0,6}$/;
  if (koreanNamePattern.test(text)) return true;

  // English author names pattern: e.g. "John Doe, Jane Smith"
  const englishNamePattern =
    /^[A-Z][a-zA-Z'-]+(?:\s+[A-Z]\.?)?\s+[A-Z][a-zA-Z'-]+[*†‡0-9]?(?:\s*(?:,|and|&)\s*[A-Z][a-zA-Z'-]+(?:\s+[A-Z]\.?)?\s+[A-Z][a-zA-Z'-]+[*†‡0-9]?){0,5}$/;
  if (englishNamePattern.test(text)) return true;

  return false;
}

function cleanAuthorText(text: string): string {
  return cleanWhitespace(
    text
      .replace(/^(저자|글쓴이|지은이|by)\s*[:：]?\s*/i, "")
      .replace(/[*†‡¹²³⁴⁵⁶⁷⁸⁹⁰]/g, "")
      .replace(/\s*[,·・]\s*/g, ", ")
  );
}

function extractJournalFromPageOne(lines: ExtractedLine[]): string {
  const candidates = [
    ...lines.slice(0, 8),
    ...lines.slice(Math.max(8, lines.length - 8)),
  ];

  const journalRegex =
    /(journal|review|quarterly|proceedings|transactions|annals|bulletin|letters|studies|vol\.\s*\d+|no\.\s*\d+|issn|학회지|학회|논문집|연구논집|연구\s*제?\d+|제\s*\d+\s*권|제\s*\d+\s*호|출판사|university press|springer|elsevier|wiley|ieee|acm)/i;

  for (const line of candidates) {
    if (line.text.length >= 4 && line.text.length <= 120 && journalRegex.test(line.text)) {
      if (!/^(https?:\/\/|doi:|mailto:)/i.test(line.text)) {
        return cleanWhitespace(line.text.replace(/^[\d\s\-–—]+/, ""));
      }
    }
  }

  return "";
}

function extractBibliographyDraft(
  fileName: string,
  metaInfo: Record<string, unknown>,
  firstPageLines: ExtractedLine[]
): BibliographyInfo {
  const topLines = firstPageLines.slice(0, 28);

  // 1. Title
  let title = isMeaningfulMetaValue(metaInfo.Title)
    ? cleanWhitespace(metaInfo.Title)
    : "";

  let titleEndIndex = -1;

  if (!title && topLines.length > 0) {
    // Filter out running headers/footers and pick lines with largest font size in top half
    const titleCandidates = topLines
      .map((line, idx) => ({ ...line, idx }))
      .filter(
        (l) =>
          l.idx < 16 &&
          l.text.length >= 4 &&
          l.text.length <= 160 &&
          !isRunningHeaderOrLabel(l.text) &&
          !isLikelyAffiliationOrAbstract(l.text) &&
          !looksLikeAuthorLine(l.text)
      );

    if (titleCandidates.length > 0) {
      const maxFont = Math.max(...titleCandidates.map((c) => c.fontSize));
      const largestLines = titleCandidates.filter(
        (c) => c.fontSize >= maxFont * 0.88
      );

      // Combine contiguous title lines (up to 3 lines)
      const first = largestLines[0];
      const combined = [first.text];
      let lastIdx = first.idx;
      for (let i = 1; i < largestLines.length && combined.length < 3; i++) {
        if (largestLines[i].idx <= lastIdx + 2) {
          combined.push(largestLines[i].text);
          lastIdx = largestLines[i].idx;
        }
      }
      title = cleanWhitespace(combined.join(" "));
      titleEndIndex = lastIdx;
    }
  }

  if (!title) {
    title = cleanFileNameToTitle(fileName);
  }

  // 2. Author
  let author = isMeaningfulMetaValue(metaInfo.Author)
    ? cleanAuthorText(metaInfo.Author)
    : "";

  if (!author && topLines.length > 0) {
    const startSearchIdx = titleEndIndex >= 0 ? Math.max(0, titleEndIndex) : 0;
    for (let i = startSearchIdx; i < Math.min(topLines.length, startSearchIdx + 12); i++) {
      const candidate = topLines[i].text;
      if (candidate === title) continue;
      if (looksLikeAuthorLine(candidate)) {
        author = cleanAuthorText(candidate);
        break;
      }
    }
  }

  // 3. Journal / Publisher
  let journal = extractJournalFromPageOne(firstPageLines);
  if (!journal && isMeaningfulMetaValue(metaInfo.Subject)) {
    const subj = cleanWhitespace(metaInfo.Subject);
    if (subj.length <= 120) {
      journal = subj;
    }
  }

  // 4. Year
  const year =
    extractYearFromText(firstPageLines) ||
    extractYearFromPdfDate(metaInfo.CreationDate) ||
    extractYearFromPdfDate(metaInfo.ModDate);

  return {
    title,
    author,
    journal,
    year,
  };
}

function reconstructPageLines(
  items: Array<{
    str?: string;
    hasEOL?: boolean;
    transform?: number[];
    height?: number;
    width?: number;
  }>
): ExtractedLine[] {
  const lines: ExtractedLine[] = [];
  let currentParts: string[] = [];
  let currentY: number | null = null;
  let maxFontSize = 0;

  const flushLine = () => {
    const joined = cleanWhitespace(currentParts.join(""));
    if (joined) {
      lines.push({
        text: joined,
        fontSize: maxFontSize || 10,
        y: currentY ?? 0,
      });
    }
    currentParts = [];
    maxFontSize = 0;
  };

  let prevEndX: number | null = null;

  for (const item of items) {
    if (typeof item.str !== "string") continue;

    const str = item.str;
    const transform = Array.isArray(item.transform) ? item.transform : null;
    const x = transform ? Number(transform[4]) : null;
    const y = transform ? Number(transform[5]) : null;
    const fontSize =
      typeof item.height === "number" && item.height > 0
        ? item.height
        : transform
          ? Math.hypot(Number(transform[0]) || 0, Number(transform[1]) || 0)
          : 10;

    if (
      currentY !== null &&
      y !== null &&
      Math.abs(y - currentY) > Math.max(fontSize * 0.55, 4)
    ) {
      flushLine();
      prevEndX = null;
    }

    if (currentY === null && y !== null) {
      currentY = y;
    }

    if (fontSize > maxFontSize) {
      maxFontSize = fontSize;
    }

    if (str.length > 0) {
      // Insert a space if there is a visible horizontal gap between chunks on the same line
      if (
        currentParts.length > 0 &&
        prevEndX !== null &&
        x !== null &&
        x - prevEndX > Math.max(fontSize * 0.18, 1.5)
      ) {
        const lastPart = currentParts[currentParts.length - 1];
        if (!/\s$/.test(lastPart) && !/^\s/.test(str)) {
          currentParts.push(" ");
        }
      }
      currentParts.push(str);
      if (x !== null && typeof item.width === "number") {
        prevEndX = x + item.width;
      } else {
        prevEndX = null;
      }
    }

    if (item.hasEOL) {
      flushLine();
      currentY = null;
      prevEndX = null;
    }
  }

  flushLine();
  return lines;
}

function linesToPageText(lines: ExtractedLine[]): string {
  if (lines.length === 0) return "";
  let output = "";

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i].text;
    if (!output) {
      output = lineText;
      continue;
    }

    // Rejoin hyphenated English word breaks across lines
    if (/[A-Za-z]-$/.test(output) && /^[a-z]/.test(lineText)) {
      output = output.slice(0, -1) + lineText;
    } else {
      output += " " + lineText;
    }
  }

  return cleanWhitespace(output);
}

export async function parsePdfFile(file: File): Promise<UploadedPaper> {
  const pdfjs = await loadPdfJs();
  const arrayBuffer = await file.arrayBuffer();

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;

  try {
    const numPages = pdfDoc.numPages;
    const pages: PdfPageText[] = [];
    let firstPageLines: ExtractedLine[] = [];
    let meaningfulChars = 0;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines = reconstructPageLines(
        textContent.items as Array<{
          str?: string;
          hasEOL?: boolean;
          transform?: number[];
          height?: number;
          width?: number;
        }>
      );

      if (pageNum === 1) {
        firstPageLines = lines;
      }

      const pageText = linesToPageText(lines);
      const meaningful = pageText.replace(/[^\p{L}\p{N}]/gu, "");
      meaningfulChars += meaningful.length;

      pages.push({
        pdfPage: pageNum,
        text: pageText,
      });

      page.cleanup();
    }

    let metaInfo: Record<string, unknown> = {};
    try {
      const metadata = await pdfDoc.getMetadata();
      if (metadata?.info && typeof metadata.info === "object") {
        metaInfo = metadata.info as Record<string, unknown>;
      }
    } catch {
      // Metadata extraction is best-effort
    }

    const avgCharsPerPage = numPages > 0 ? meaningfulChars / numPages : 0;
    const isScanned =
      meaningfulChars < 30 || (avgCharsPerPage < 15 && meaningfulChars < 80);

    const bibliography = extractBibliographyDraft(
      file.name,
      metaInfo,
      firstPageLines
    );

    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `paper-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    return {
      id,
      fileName: file.name,
      fileSize: file.size,
      numPages,
      startPage: 1,
      bibliography,
      pages,
      totalChars: meaningfulChars,
      isScanned,
      uploadedAt: Date.now(),
    };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}
