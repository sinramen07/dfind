"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import {
  buildFormattedFootnotes,
  buildSortedBibliography,
  CITATION_STYLE_OPTIONS,
} from "@/lib/citations";
import { normalizeQueryText } from "@/lib/search-engine";
import type { CitationStyle, FootnoteEntry, UploadedPaper } from "@/lib/types";

interface CitationOutputPanelProps {
  draftText: string;
  footnotes: FootnoteEntry[];
  papers: UploadedPaper[];
  citationStyle: CitationStyle;
  useRepeatShorthand: boolean;
  onChangeCitationStyle: (style: CitationStyle) => void;
  onToggleRepeatShorthand: (enabled: boolean) => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy copy fallback
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CitationOutputPanel({
  draftText,
  footnotes,
  papers,
  citationStyle,
  useRepeatShorthand,
  onChangeCitationStyle,
  onToggleRepeatShorthand,
}: CitationOutputPanelProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const cleanedDraft = normalizeQueryText(draftText);
  const formattedFootnotes = buildFormattedFootnotes(
    footnotes,
    papers,
    citationStyle,
    useRepeatShorthand
  );
  const bibliographyItems = buildSortedBibliography(
    footnotes,
    papers,
    citationStyle
  );

  const markersString = formattedFootnotes.map((f) => `[${f.number}]`).join("");
  const draftWithMarkersText =
    cleanedDraft || markersString ? `${cleanedDraft}${markersString}` : "";
  const footnotesOnlyText = formattedFootnotes
    .map((f) => f.formatted)
    .join("\n");
  const bibliographyOnlyText = bibliographyItems
    .map((b) => b.formatted)
    .join("\n");
  const draftAndFootnotesText = [draftWithMarkersText, footnotesOnlyText]
    .filter(Boolean)
    .join("\n\n");

  const handleCopy = async (key: string, text: string, label: string) => {
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (!ok) return;

    setCopiedKey(key);
    setCopyToast(`${label} 복사되었습니다.`);

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
      setCopyToast(null);
    }, 2000);
  };

  return (
    <section
      aria-label="각주 및 참고문헌 영역"
      className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs"
    >
      {/* Top-Right Copy Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3.5">
        <h2 className="text-base font-semibold tracking-tight text-black">
          초안 미리보기 · 각주 · 참고문헌
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!draftAndFootnotesText}
            onClick={() =>
              handleCopy("draft+footnotes", draftAndFootnotesText, "본문+각주가")
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:bg-neutral-50 disabled:text-neutral-400"
          >
            {copiedKey === "draft+footnotes" ? (
              <Check className="h-3.5 w-3.5 text-red-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>본문+각주 복사</span>
          </button>

          <button
            type="button"
            disabled={!footnotesOnlyText}
            onClick={() =>
              handleCopy("footnotes", footnotesOnlyText, "각주 목록이")
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-black transition-colors hover:border-black hover:bg-neutral-100 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:bg-neutral-50 disabled:text-neutral-400"
          >
            {copiedKey === "footnotes" ? (
              <Check className="h-3.5 w-3.5 text-red-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>각주 목록만 복사</span>
          </button>

          <button
            type="button"
            disabled={!bibliographyOnlyText}
            onClick={() =>
              handleCopy("bibliography", bibliographyOnlyText, "참고문헌이")
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-black transition-colors hover:border-black hover:bg-neutral-100 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:bg-neutral-50 disabled:text-neutral-400"
          >
            {copiedKey === "bibliography" ? (
              <Check className="h-3.5 w-3.5 text-red-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>참고문헌 복사</span>
          </button>
        </div>
      </div>

      {/* Brief Clipboard Copy Completion Notice */}
      {copyToast && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-black bg-black px-3.5 py-2 text-xs font-medium text-white"
        >
          <Check className="h-4 w-4 shrink-0 text-red-500" />
          <span>{copyToast}</span>
        </div>
      )}

      {/* Draft Preview */}
      <div aria-label="초안 미리보기">
        <h3 className="text-sm font-semibold tracking-tight text-black">
          초안 미리보기
        </h3>
        <div className="mt-2 min-h-14 rounded-xl border border-neutral-200 bg-neutral-50/70 px-4 py-3 font-serif text-sm leading-7 text-neutral-900">
          {(cleanedDraft || formattedFootnotes.length > 0) && (
            <p className="break-words">
              {cleanedDraft}
              {formattedFootnotes.map((f) => (
                <sup
                  key={f.entry.id}
                  className="ml-0.5 font-sans text-xs font-bold text-red-600 tabular-nums"
                >
                  [{f.number}]
                </sup>
              ))}
            </p>
          )}
        </div>
      </div>

      {/* Footnote List & Sorted Bibliography */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Footnote List */}
        <div
          aria-label="각주 목록 영역"
          className="flex flex-col rounded-xl border border-neutral-200 bg-neutral-50/50 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-black">
              각주 목록
            </h3>

            <select
              value={citationStyle}
              onChange={(e) =>
                onChangeCitationStyle(e.target.value as CitationStyle)
              }
              aria-label="각주 양식 선택"
              className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-black shadow-2xs focus:border-red-600 focus:ring-2 focus:ring-red-100 focus:outline-none"
            >
              {CITATION_STYLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2">
            <span className="text-xs font-medium text-neutral-800">
              반복 각주 표기
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={useRepeatShorthand}
              aria-label="반복 각주 표기"
              onClick={() => onToggleRepeatShorthand(!useRepeatShorthand)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:ring-2 focus:ring-red-200 focus:outline-none ${
                useRepeatShorthand ? "bg-red-600" : "bg-neutral-300"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  useRepeatShorthand ? "translate-x-4.5" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {formattedFootnotes.length > 0 && (
            <ol className="mt-3 flex flex-col gap-2">
              {formattedFootnotes.map(({ entry, formatted }) => (
                <li
                  key={entry.id}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-2 font-serif text-xs leading-relaxed text-neutral-900 break-words"
                >
                  {formatted}
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Sorted Bibliography */}
        <div
          aria-label="참고문헌 영역"
          className="flex flex-col rounded-xl border border-neutral-200 bg-neutral-50/50 p-4"
        >
          <h3 className="text-sm font-semibold tracking-tight text-black">
            참고문헌(가나다/알파벳순)
          </h3>

          {bibliographyItems.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {bibliographyItems.map((item) => (
                <li
                  key={item.key}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-2 font-serif text-xs leading-relaxed text-neutral-900 break-words"
                >
                  {item.formatted}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
