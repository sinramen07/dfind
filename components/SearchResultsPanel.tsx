"use client";

import { BookmarkPlus } from "lucide-react";
import { getPrintedPage } from "@/lib/citations";
import type { SearchResult, UploadedPaper } from "@/lib/types";

interface SearchResultsPanelProps {
  results: SearchResult[];
  hasSearched: boolean;
  papers: UploadedPaper[];
  onAddFootnote: (result: SearchResult, paper: UploadedPaper) => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightedSentence({
  sentence,
  terms,
}: {
  sentence: string;
  terms: string[];
}) {
  if (terms.length === 0) {
    return <>{sentence}</>;
  }

  const pattern = new RegExp(
    `(${terms.map((t) => escapeRegExp(t)).join("|")})`,
    "gi"
  );
  const parts = sentence.split(pattern);
  const lowerTermSet = new Set(terms.map((t) => t.toLowerCase()));

  return (
    <>
      {parts.map((part, idx) => {
        if (lowerTermSet.has(part.toLowerCase())) {
          return (
            <mark
              key={idx}
              className="rounded bg-red-100 px-0.5 font-semibold text-red-950"
            >
              {part}
            </mark>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

export function SearchResultsPanel({
  results,
  hasSearched,
  papers,
  onAddFootnote,
}: SearchResultsPanelProps) {
  if (!hasSearched) {
    return null;
  }

  const paperMap = new Map(papers.map((p) => [p.id, p]));

  return (
    <section
      aria-label="인용문 탐색 결과"
      className="flex flex-col gap-3.5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs"
    >
      <h2 className="text-base font-semibold tracking-tight text-black">
        탐색 결과
      </h2>

      {results.length === 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-6 text-center text-xs text-neutral-600">
          일치하는 인용 문장이 없습니다.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {results.map((result, idx) => {
            const paper = paperMap.get(result.paperId);
            if (!paper) return null;

            const printedPage = getPrintedPage(result.pdfPage, paper.startPage);

            return (
              <article
                key={result.id}
                className="rounded-xl border border-neutral-200 bg-neutral-50/50 p-4 transition-all hover:border-red-300 hover:bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <span className="mt-0.5 inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md bg-black px-1.5 text-[11px] font-semibold text-white tabular-nums">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold leading-snug text-black">
                        {paper.bibliography.title || paper.fileName}
                      </h3>
                      <span className="mt-1 inline-flex items-center rounded-md border border-neutral-300 bg-white px-2 py-0.5 text-xs font-semibold text-black tabular-nums">
                        p. {printedPage}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 tabular-nums">
                      유사도 {result.score}점
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddFootnote(result, paper)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700 active:bg-red-800"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      <span>각주 달기</span>
                    </button>
                  </div>
                </div>

                <p className="mt-3 rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 font-serif text-[13.5px] leading-relaxed text-neutral-900">
                  <HighlightedSentence
                    sentence={result.sentence}
                    terms={result.matchedTerms}
                  />
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
