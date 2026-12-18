export interface ParsedCitation {
  author?: string;
  title?: string;
  journal?: string;
  year?: string;
  startPage?: number;
}

export interface CitationParseSummary {
  parsed: ParsedCitation;
  extractedLabels: string[];
  missingLabels: string[];
  summaryText: string;
}

function cleanSpaces(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trimEdgePunctuation(text: string): string {
  return cleanSpaces(text)
    .replace(/^[,.:;\-–—·/|\s]+/, "")
    .replace(/[,.:;\-–—·/|\s]+$/, "")
    .trim();
}

function cleanAuthor(raw: string): string {
  const base = cleanSpaces(raw)
    .replace(/^[,.:;\s]+/, "")
    .replace(/[,:\s]+$/, "");

  if (/(?:\bet al|\bJr|\bSr)\.$/i.test(base) || /\b[A-Z]\.$/.test(base)) {
    return base;
  }

  return base.replace(/\.+$/, "").trim();
}

function cleanTitle(raw: string): string {
  return cleanSpaces(raw)
    .replace(/^["“”'‘’「」『』《》<>]+/, "")
    .replace(/["“”'‘’「」『』《》<>]+$/, "")
    .replace(/[,.\s]+$/, "")
    .trim();
}

function cleanJournal(raw: string): string {
  return trimEdgePunctuation(
    raw
      .replace(/[『』《》]/g, " ")
      .replace(/\s*,\s*,+/g, ", ")
      .replace(/\(\s*\)/g, "")
  );
}

function stripLeadingIndexAndTrailingIdentifiers(input: string): string {
  return cleanSpaces(input)
    .replace(/^(?:\[\d+\]|\(\d+\)|\d+[.)])\s+/, "")
    .replace(/\s*(?:https?:\/\/\S+|doi\s*:\s*\S+|UCI\s*:\s*\S+)\.?$/gi, "")
    .trim();
}

function isLikelyYearRange(first: number, second: number): boolean {
  return first >= 1900 && first <= 2099 && second >= first && second <= 2099;
}

function extractStartPage(text: string): {
  startPage?: number;
  remaining: string;
} {
  // 1. Korean explicit suffix: "145-172쪽", "145~172면", "145쪽"
  const koreanPageRegex =
    /(?:^|[,;:\s(])(\d{1,5})(?:\s*[-~–—−]\s*(\d{1,5}))?\s*(?:쪽|면)(?=\s*(?:[.,;)\]]|$))/;
  const koMatch = text.match(koreanPageRegex);
  if (koMatch) {
    const startPage = Number.parseInt(koMatch[1], 10);
    if (startPage >= 1) {
      const remaining = cleanSpaces(
        text.slice(0, koMatch.index) +
          " " +
          text.slice((koMatch.index ?? 0) + koMatch[0].length)
      );
      return { startPage, remaining };
    }
  }

  // 2. Explicit p. / pp. prefix: "pp. 145~172", "p. 145", "pp 145-172"
  const pPrefixRegex =
    /(?:^|[,;:\s(])pp?\.?\s*(\d{1,5})(?:\s*[-~–—−]\s*(\d{1,5}))?(?=\s*(?:[.,;)\]]|$))/i;
  const pMatch = text.match(pPrefixRegex);
  if (pMatch) {
    const startPage = Number.parseInt(pMatch[1], 10);
    if (startPage >= 1) {
      const remaining = cleanSpaces(
        text.slice(0, pMatch.index) +
          " " +
          text.slice((pMatch.index ?? 0) + pMatch[0].length)
      );
      return { startPage, remaining };
    }
  }

  // 3. Colon-prefixed page after year or volume: "(2024): 145-172" or "12(3): 145"
  const colonPageRegex =
    /:\s*(\d{1,5})(?:\s*[-~–—−]\s*(\d{1,5}))?(?=\s*(?:[.,;)\]]|$))/;
  const colonMatch = text.match(colonPageRegex);
  if (colonMatch) {
    const first = Number.parseInt(colonMatch[1], 10);
    const second = colonMatch[2] ? Number.parseInt(colonMatch[2], 10) : null;
    if (first >= 1 && (second === null || !isLikelyYearRange(first, second))) {
      const remaining = cleanSpaces(
        text.slice(0, colonMatch.index) +
          " " +
          text.slice((colonMatch.index ?? 0) + colonMatch[0].length)
      );
      return { startPage: first, remaining };
    }
  }

  // 4. General page range: "145-172", "145~172", "5998–6008" (prefer last occurrence near end)
  const rangeGlobalRegex =
    /(?:^|[,;\s])(\d{1,5})\s*[-~–—−]\s*(\d{1,5})(?=\s*(?:[.,;)\]]|$))/g;
  const rangeMatches = Array.from(text.matchAll(rangeGlobalRegex));
  for (let i = rangeMatches.length - 1; i >= 0; i--) {
    const m = rangeMatches[i];
    const first = Number.parseInt(m[1], 10);
    const second = Number.parseInt(m[2], 10);
    if (first >= 1 && second >= first && !isLikelyYearRange(first, second)) {
      const idx = m.index ?? 0;
      const remaining = cleanSpaces(
        text.slice(0, idx) + " " + text.slice(idx + m[0].length)
      );
      return { startPage: first, remaining };
    }
  }

  return { remaining: text };
}

function extractYearFromSegment(text: string): {
  year?: string;
  remaining: string;
} {
  // 1. Parenthesized year: (2024), (2024a), (2024.06), (2024년)
  const parenYearRegex =
    /\(\s*((?:19|20)\d{2})(?:[a-z]|년|[.,\s]+\d{1,2}월?)?\s*\)/i;
  const parenMatch = text.match(parenYearRegex);
  if (parenMatch) {
    const idx = parenMatch.index ?? 0;
    const remaining = cleanSpaces(
      text.slice(0, idx) + " " + text.slice(idx + parenMatch[0].length)
    );
    return { year: parenMatch[1], remaining };
  }

  // 2. Comma/period/space bounded year: ", 2024," / ", 2024." / "2024년"
  const boundedYearRegex =
    /(?:^|[,.;:\s])((?:19|20)\d{2})(?:년)?(?=\s*(?:[,.;:)]|$))/g;
  const matches = Array.from(text.matchAll(boundedYearRegex));
  if (matches.length > 0) {
    // Prefer the last standalone year in post-title metadata segment
    const m = matches[matches.length - 1];
    const idx = m.index ?? 0;
    const remaining = cleanSpaces(
      text.slice(0, idx) + " " + text.slice(idx + m[0].length)
    );
    return { year: m[1], remaining };
  }

  return { remaining: text };
}

const QUOTED_TITLE_PATTERNS = [
  /「([^」]+)」/,
  /“([^”]+)”/,
  /"([^"]+)"/,
  /‘([^’]+)’/,
  /'([^']{3,})'/,
];

function findQuotedTitle(text: string): {
  before: string;
  title: string;
  after: string;
} | null {
  for (const pattern of QUOTED_TITLE_PATTERNS) {
    const match = text.match(pattern);
    if (match && match.index !== undefined && match[1].trim().length >= 2) {
      return {
        before: text.slice(0, match.index),
        title: cleanTitle(match[1]),
        after: text.slice(match.index + match[0].length),
      };
    }
  }
  return null;
}

function splitApaTitleAndJournal(rest: string): {
  title?: string;
  journal?: string;
} {
  const trimmed = cleanSpaces(rest);
  if (!trimmed) return {};

  // Protect common academic abbreviations before finding sentence boundary
  const protectedText = trimmed.replace(
    /\b(et al|e\.g|i\.e|vs|cf|Dr|Prof|Vol|No|pp|p|Fig|Eq|St|U\.S|U\.K)\./gi,
    "$1__DOT__"
  );

  // Split at the first sentence terminator (. / ? / !) followed by space and remaining publication info
  const boundaryMatch = protectedText.match(/^(.+?[.?!])\s+(.+)$/);
  if (boundaryMatch) {
    const title = cleanTitle(boundaryMatch[1].replace(/__DOT__/g, "."));
    const journal = cleanJournal(boundaryMatch[2].replace(/__DOT__/g, "."));
    return {
      title: title || undefined,
      journal: journal || undefined,
    };
  }

  // No sentence boundary: check if book/journal bracket exists
  const journalBracket = trimmed.match(/『([^』]+)』/);
  if (journalBracket && journalBracket.index !== undefined) {
    const titlePart = cleanTitle(trimmed.slice(0, journalBracket.index));
    const journalPart = cleanJournal(trimmed.slice(journalBracket.index));
    return {
      title: titlePart || undefined,
      journal: journalPart || undefined,
    };
  }

  return {
    title: cleanTitle(trimmed) || undefined,
  };
}

export function parseCitation(rawInput: string): ParsedCitation {
  const normalized = stripLeadingIndexAndTrailingIdentifiers(rawInput);
  if (!normalized) return {};

  // Branch 1: APA / Author (Year) pattern
  // e.g. "홍길동. (2024). 논문 제목. 학술지명, 12(3), 145-172."
  // e.g. "Vaswani, A., et al. (2017). Attention is all you need. Advances in Neural Information Processing Systems, 30, 5998–6008."
  // e.g. "홍길동(2024), 「논문 제목」, 『학술지명』, 12(3), 145-172."
  const apaLeadRegex =
    /^(.+?)\s*\(((?:19|20)\d{2})(?:[a-z]|년|[.,\s]+\d{1,2}월?)?\)\s*[.,:]?\s*(.+)$/i;
  const apaMatch = normalized.match(apaLeadRegex);

  if (apaMatch && apaMatch[1].trim().length >= 2) {
    const author = cleanAuthor(apaMatch[1]);
    const year = apaMatch[2];
    const afterYear = cleanSpaces(apaMatch[3]);

    // Check if afterYear uses quoted title (e.g. "홍길동(2024), 「논문 제목」, 『학술지명』, 145-172.")
    const quotedAfterYear = findQuotedTitle(afterYear);
    if (quotedAfterYear && quotedAfterYear.before.trim().length <= 4) {
      const { startPage, remaining: afterPage } = extractStartPage(
        quotedAfterYear.after
      );
      const journal = cleanJournal(afterPage);
      return {
        author: author || undefined,
        title: quotedAfterYear.title || undefined,
        journal: journal || undefined,
        year,
        startPage,
      };
    }

    // Standard APA unquoted title
    const { startPage, remaining: withoutPage } = extractStartPage(afterYear);
    const { title, journal } = splitApaTitleAndJournal(withoutPage);

    return {
      author: author || undefined,
      title,
      journal,
      year,
      startPage,
    };
  }

  // Branch 2: Quoted title format (국문 일반 / KCI / DBpia / RISS / Chicago)
  // e.g. "홍길동, 「논문 제목」, 『학술지명』 제12권 제3호, 2024, 145-172쪽."
  // e.g. '홍길동, "논문 제목", 학술지명 12(3), 발행처, 2024, pp. 145~172.'
  const quoted = findQuotedTitle(normalized);
  if (quoted) {
    const beforeYearExtracted = extractYearFromSegment(quoted.before);
    const author = cleanAuthor(beforeYearExtracted.remaining);

    const { startPage, remaining: afterPage } = extractStartPage(quoted.after);
    const afterYearExtracted = extractYearFromSegment(afterPage);
    const year = afterYearExtracted.year ?? beforeYearExtracted.year;
    const journal = cleanJournal(afterYearExtracted.remaining);

    return {
      author: author || undefined,
      title: quoted.title || undefined,
      journal: journal || undefined,
      year,
      startPage,
    };
  }

  // Branch 3: Fallback unquoted comma/period format
  const { startPage, remaining: withoutPage } = extractStartPage(normalized);

  // Extract year from tail segments first to avoid grabbing years embedded in a title
  const commaParts = withoutPage
    .split(/\s*,\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (commaParts.length >= 3) {
    const author = cleanAuthor(commaParts[0]);
    const title = cleanTitle(commaParts[1]);
    const tailJoined = commaParts.slice(2).join(", ");
    const { year, remaining: journalRaw } = extractYearFromSegment(tailJoined);
    const journal = cleanJournal(journalRaw);

    return {
      author: author || undefined,
      title: title || undefined,
      journal: journal || undefined,
      year,
      startPage,
    };
  }

  const { year, remaining } = extractYearFromSegment(withoutPage);
  const { title, journal } = splitApaTitleAndJournal(remaining);

  return {
    title,
    journal,
    year,
    startPage,
  };
}

export function summarizeParsedCitation(
  parsed: ParsedCitation
): CitationParseSummary {
  const extractedLabels: string[] = [];
  const missingLabels: string[] = [];

  if (parsed.author) {
    extractedLabels.push("저자");
  } else {
    missingLabels.push("저자");
  }

  if (parsed.title) {
    extractedLabels.push("제목");
  } else {
    missingLabels.push("제목");
  }

  if (parsed.journal) {
    extractedLabels.push("학술지명");
  } else {
    missingLabels.push("학술지명");
  }

  if (parsed.year) {
    extractedLabels.push("연도");
  } else {
    missingLabels.push("연도");
  }

  if (parsed.startPage !== undefined) {
    extractedLabels.push(`시작 쪽수(${parsed.startPage}쪽)`);
  } else {
    missingLabels.push("시작 쪽수");
  }

  let summaryText: string;
  if (extractedLabels.length === 0) {
    summaryText = "추출된 항목이 없습니다. 서지정보를 직접 확인해 주세요.";
  } else if (missingLabels.length === 0) {
    summaryText = `추출 완료: ${extractedLabels.join(", ")}`;
  } else {
    summaryText = `추출 완료: ${extractedLabels.join(", ")} / 직접 확인 필요: ${missingLabels.join(", ")}`;
  }

  return {
    parsed,
    extractedLabels,
    missingLabels,
    summaryText,
  };
}
