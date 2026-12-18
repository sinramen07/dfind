import type { SearchResult, UploadedPaper } from "./types";

const STOPWORDS = new Set([
  // Korean high-frequency function words
  "것",
  "수",
  "등",
  "및",
  "또한",
  "그리고",
  "그러나",
  "하지만",
  "따라서",
  "즉",
  "위해",
  "대한",
  "통해",
  "관한",
  "따라",
  "경우",
  "때문",
  "있다",
  "있는",
  "있으며",
  "있고",
  "없다",
  "한다",
  "하는",
  "하며",
  "하고",
  "된다",
  "되는",
  "되었다",
  "이다",
  "이는",
  "이를",
  "이러한",
  "그러한",
  "본",
  "이",
  "그",
  "저",
  "더",
  "매우",
  "가장",
  // English stopwords
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "from",
  "are",
  "was",
  "were",
  "have",
  "has",
  "had",
  "not",
  "but",
  "can",
  "will",
  "into",
  "about",
  "their",
  "there",
  "which",
  "when",
  "what",
  "where",
  "while",
  "than",
  "then",
  "also",
  "such",
  "these",
  "those",
  "been",
  "being",
]);

const KOREAN_SUFFIXES = [
  "에서는",
  "으로는",
  "이라는",
  "에게서",
  "로부터",
  "까지는",
  "부터는",
  "이라고",
  "이며",
  "이고",
  "이다",
  "에서",
  "으로",
  "에게",
  "한테",
  "부터",
  "까지",
  "처럼",
  "보다",
  "에는",
  "에도",
  "와는",
  "과는",
  "이나",
  "든지",
  "들은",
  "들을",
  "들이",
  "들의",
  "은",
  "는",
  "이",
  "가",
  "을",
  "를",
  "의",
  "에",
  "로",
  "와",
  "과",
  "도",
  "만",
];

export function normalizeQueryText(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stemToken(token: string): string {
  // Korean particle stripping for Hangul words of length >= 3
  if (/^[가-힣]+$/.test(token) && token.length >= 3) {
    for (const suffix of KOREAN_SUFFIXES) {
      if (token.endsWith(suffix) && token.length - suffix.length >= 2) {
        return token.slice(0, -suffix.length);
      }
    }
    return token;
  }

  // Light English plural/inflection normalization
  if (/^[a-z]+$/.test(token) && token.length >= 5) {
    if (token.endsWith("ies")) return token.slice(0, -3) + "y";
    if (token.endsWith("ing") && token.length >= 6) return token.slice(0, -3);
    if (token.endsWith("ed") && token.length >= 5) return token.slice(0, -2);
    if (token.endsWith("es") && token.length >= 5) return token.slice(0, -2);
    if (token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  }

  return token;
}

interface TokenProfile {
  exactWords: string[];
  stemmedWords: string[];
  wordBigrams: string[];
  charBigrams: Set<string>;
  normalizedCompact: string;
}

function buildTokenProfile(text: string): TokenProfile {
  const lower = text.toLowerCase();
  const rawTokens = lower.match(/[가-힣]+|[a-z0-9]+(?:['-][a-z0-9]+)*/g) ?? [];

  const exactWords: string[] = [];
  const stemmedWords: string[] = [];

  for (const raw of rawTokens) {
    const isHangul = /^[가-힣]+$/.test(raw);
    if (!isHangul && raw.length < 2) continue;
    if (isHangul && raw.length < 2 && STOPWORDS.has(raw)) continue;
    if (STOPWORDS.has(raw)) continue;

    exactWords.push(raw);
    const stemmed = stemToken(raw);
    if (!STOPWORDS.has(stemmed)) {
      stemmedWords.push(stemmed);
    }
  }

  const wordBigrams: string[] = [];
  for (let i = 0; i < stemmedWords.length - 1; i++) {
    wordBigrams.push(`${stemmedWords[i]} ${stemmedWords[i + 1]}`);
  }

  // Character 2-grams over meaningful tokens (captures Korean compound words & spacing variants)
  const charBigrams = new Set<string>();
  const joinedForCharGrams = stemmedWords.join("");
  for (let i = 0; i < joinedForCharGrams.length - 1; i++) {
    charBigrams.add(joinedForCharGrams.slice(i, i + 2));
  }

  return {
    exactWords,
    stemmedWords,
    wordBigrams,
    charBigrams,
    normalizedCompact: stemmedWords.join(" "),
  };
}

export function splitIntoSentences(pageText: string): string[] {
  const cleaned = normalizeQueryText(pageText);
  if (!cleaned) return [];

  // Protect common academic abbreviations and decimal numbers from false sentence splits
  const protectedText = cleaned
    .replace(
      /\b(et al|e\.g|i\.e|vs|cf|Fig|Eq|Vol|No|pp|p|Dr|Prof|Mr|Mrs|Ms|Jr|Sr|Inc|Ltd)\./gi,
      "$1__DOT__"
    )
    .replace(/(\d)\.(\d)/g, "$1__DOT__$2");

  const rawParts = protectedText
    .split(/(?<=[.?!。！？])\s+(?=[가-힣A-Za-z0-9"'“‘(\[])/)
    .map((part) => part.replace(/__DOT__/g, ".").trim())
    .filter((part) => part.length > 0);

  // Merge overly short fragments and split overly long blocks
  const sentences: string[] = [];

  for (const part of rawParts) {
    if (part.length < 22 && sentences.length > 0 && sentences[sentences.length - 1].length < 260) {
      sentences[sentences.length - 1] = `${sentences[sentences.length - 1]} ${part}`;
    } else if (part.length > 460) {
      // Split very long run-on PDF paragraphs into readable chunks at punctuation or clause marks
      const subParts = part.split(/(?<=[;:])\s+|(?<=다\.)\s+/);
      let buffer = "";
      for (const sub of subParts) {
        if (!buffer) {
          buffer = sub;
        } else if (buffer.length + sub.length + 1 <= 360) {
          buffer = `${buffer} ${sub}`;
        } else {
          sentences.push(buffer.trim());
          buffer = sub;
        }
      }
      if (buffer.trim()) {
        sentences.push(buffer.trim());
      }
    } else {
      sentences.push(part);
    }
  }

  return sentences.filter((s) => s.replace(/[^\p{L}\p{N}]/gu, "").length >= 8);
}

interface CandidateDoc {
  paperId: string;
  pdfPage: number;
  sentence: string;
  profile: TokenProfile;
  exactSet: Set<string>;
  stemmedSet: Set<string>;
  bigramSet: Set<string>;
}

function extractMatchedTermsForHighlight(
  sentence: string,
  queryProfile: TokenProfile
): string[] {
  const lowerSentence = sentence.toLowerCase();
  const matched = new Set<string>();

  for (const word of queryProfile.exactWords) {
    if (
      (word.length >= 2 || queryProfile.exactWords.length === 1) &&
      lowerSentence.includes(word)
    ) {
      matched.add(word);
    }
  }

  for (const stem of queryProfile.stemmedWords) {
    if (stem.length >= 2 && lowerSentence.includes(stem)) {
      matched.add(stem);
    }
  }

  // Sort longest first so highlight regex matches longer phrases/words before shorter stems
  return Array.from(matched).sort((a, b) => b.length - a.length);
}

export function searchCitations(
  rawQuery: string,
  papers: UploadedPaper[],
  maxResults = 25
): SearchResult[] {
  const normalizedQuery = normalizeQueryText(rawQuery);
  if (!normalizedQuery) return [];

  const queryProfile = buildTokenProfile(normalizedQuery);
  if (
    queryProfile.exactWords.length === 0 &&
    queryProfile.stemmedWords.length === 0 &&
    queryProfile.charBigrams.size === 0
  ) {
    return [];
  }

  // 1. Gather all candidate sentences across uploaded text-extractable PDFs
  const candidates: CandidateDoc[] = [];
  for (const paper of papers) {
    if (paper.isScanned) continue;
    for (const page of paper.pages) {
      const sentences = splitIntoSentences(page.text);
      for (const sentence of sentences) {
        const profile = buildTokenProfile(sentence);
        if (profile.stemmedWords.length === 0 && profile.charBigrams.size === 0) {
          continue;
        }
        candidates.push({
          paperId: paper.id,
          pdfPage: page.pdfPage,
          sentence,
          profile,
          exactSet: new Set(profile.exactWords),
          stemmedSet: new Set(profile.stemmedWords),
          bigramSet: new Set(profile.wordBigrams),
        });
      }
    }
  }

  const totalDocs = candidates.length;
  if (totalDocs === 0) return [];

  // 2. Compute Document Frequency (DF) for rare-word IDF weighting
  const exactDf = new Map<string, number>();
  const stemmedDf = new Map<string, number>();
  const bigramDf = new Map<string, number>();

  for (const doc of candidates) {
    for (const t of doc.exactSet) {
      exactDf.set(t, (exactDf.get(t) ?? 0) + 1);
    }
    for (const t of doc.stemmedSet) {
      stemmedDf.set(t, (stemmedDf.get(t) ?? 0) + 1);
    }
    for (const bg of doc.bigramSet) {
      bigramDf.set(bg, (bigramDf.get(bg) ?? 0) + 1);
    }
  }

  const calcIdf = (dfMap: Map<string, number>, term: string): number => {
    const df = dfMap.get(term) ?? 0;
    return Math.log((totalDocs + 1) / (df + 1)) + 1;
  };

  // Deduplicated query terms + IDF weights
  const queryExactUnique = Array.from(new Set(queryProfile.exactWords));
  const queryStemUnique = Array.from(new Set(queryProfile.stemmedWords));
  const queryBigramUnique = Array.from(new Set(queryProfile.wordBigrams));

  const totalExactIdf = queryExactUnique.reduce(
    (sum, t) => sum + calcIdf(exactDf, t),
    0
  );
  const totalStemIdf = queryStemUnique.reduce(
    (sum, t) => sum + calcIdf(stemmedDf, t),
    0
  );
  const totalBigramIdf = queryBigramUnique.reduce(
    (sum, bg) => sum + calcIdf(bigramDf, bg),
    0
  );

  const lowerNormalizedQuery = normalizedQuery.toLowerCase();

  // 3. Score each candidate sentence
  const scored: SearchResult[] = [];
  const seenKey = new Set<string>();

  for (let idx = 0; idx < candidates.length; idx++) {
    const doc = candidates[idx];

    // (a) IDF-weighted stemmed word overlap (recall + light length normalization)
    let matchedStemIdf = 0;
    let stemHits = 0;
    for (const t of queryStemUnique) {
      if (doc.stemmedSet.has(t)) {
        matchedStemIdf += calcIdf(stemmedDf, t);
        stemHits++;
      }
    }
    const stemRecall = totalStemIdf > 0 ? matchedStemIdf / totalStemIdf : 0;

    // (b) IDF-weighted exact 어절 match
    let matchedExactIdf = 0;
    for (const t of queryExactUnique) {
      if (doc.exactSet.has(t)) {
        matchedExactIdf += calcIdf(exactDf, t);
      }
    }
    const exactScore = totalExactIdf > 0 ? matchedExactIdf / totalExactIdf : 0;

    // (c) IDF-weighted word bigram similarity
    let matchedBigramIdf = 0;
    for (const bg of queryBigramUnique) {
      if (doc.bigramSet.has(bg)) {
        matchedBigramIdf += calcIdf(bigramDf, bg);
      }
    }
    const wordBigramScore =
      totalBigramIdf > 0 ? matchedBigramIdf / totalBigramIdf : stemRecall;

    // (d) Character 2-gram containment / Dice similarity (strong for Korean compounds)
    let charBigramHits = 0;
    if (queryProfile.charBigrams.size > 0 && doc.profile.charBigrams.size > 0) {
      for (const cb of queryProfile.charBigrams) {
        if (doc.profile.charBigrams.has(cb)) {
          charBigramHits++;
        }
      }
    }
    const charContainment =
      queryProfile.charBigrams.size > 0
        ? charBigramHits / queryProfile.charBigrams.size
        : 0;
    const charDice =
      queryProfile.charBigrams.size + doc.profile.charBigrams.size > 0
        ? (2 * charBigramHits) /
          (queryProfile.charBigrams.size + doc.profile.charBigrams.size)
        : 0;
    const charBigramScore = charContainment * 0.72 + charDice * 0.28;

    // Skip candidates with no real lexical or subword overlap
    if (stemHits === 0 && charContainment < 0.28) {
      continue;
    }

    // (e) Exact phrase containment bonus
    let phraseBonus = 0;
    if (
      lowerNormalizedQuery.length >= 4 &&
      doc.sentence.toLowerCase().includes(lowerNormalizedQuery)
    ) {
      phraseBonus = 0.14;
    } else if (
      queryProfile.normalizedCompact.length >= 5 &&
      doc.profile.normalizedCompact.includes(queryProfile.normalizedCompact)
    ) {
      phraseBonus = 0.08;
    }

    // Penalize excessively long noisy sentences slightly so concise quotes rank cleaner
    const lengthPenalty =
      doc.sentence.length > 340
        ? Math.max(0.86, 1 - (doc.sentence.length - 340) / 1400)
        : 1;

    const rawScore =
      (stemRecall * 0.46 +
        exactScore * 0.14 +
        wordBigramScore * 0.22 +
        charBigramScore * 0.18 +
        phraseBonus) *
      lengthPenalty;

    const percentage = Math.min(100, Math.round(rawScore * 100));

    // Keep meaningful candidates only
    if (percentage < 14) continue;

    // Deduplicate identical snippets on the same paper/page
    const dedupeKey = `${doc.paperId}:${doc.pdfPage}:${doc.sentence.slice(0, 70)}`;
    if (seenKey.has(dedupeKey)) continue;
    seenKey.add(dedupeKey);

    const matchedTerms = extractMatchedTermsForHighlight(
      doc.sentence,
      queryProfile
    );

    scored.push({
      id: `${doc.paperId}-${doc.pdfPage}-${idx}`,
      paperId: doc.paperId,
      pdfPage: doc.pdfPage,
      sentence: doc.sentence,
      score: percentage,
      matchedTerms,
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.matchedTerms.length - a.matchedTerms.length;
  });

  return scored.slice(0, maxResults);
}
