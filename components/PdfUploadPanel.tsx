"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import type { BibliographyInfo, UploadedPaper } from "@/lib/types";
import {
  parseCitation,
  summarizeParsedCitation,
  type ParsedCitation,
} from "@/utils/parseCitation";

interface PdfUploadPanelProps {
  papers: UploadedPaper[];
  isParsing: boolean;
  uploadError: string | null;
  onFilesSelected: (files: FileList | File[]) => void;
  onUpdateBibliography: (
    paperId: string,
    field: keyof BibliographyInfo,
    value: string
  ) => void;
  onUpdateStartPage: (paperId: string, startPage: number) => void;
  onApplyParsedCitation: (paperId: string, parsed: ParsedCitation) => void;
  onRemovePaper: (paperId: string) => void;
}

const CITATION_PLACEHOLDER =
  "DBpia · RISS · KCI · APA 인용문을 붙여넣으세요\n예) 홍길동, 「논문 제목」, 『학술지명』 제12권 제3호, 2024, 145-172쪽.\n예) Vaswani, A., et al. (2017). Attention is all you need. NeurIPS, 30, 5998–6008.";

function CitationAutoFillBox({
  onApply,
}: {
  onApply: (parsed: ParsedCitation) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [citationText, setCitationText] = useState("");
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  const handleApply = () => {
    if (!citationText.trim()) {
      setResultMessage("인용문을 입력해 주세요.");
      return;
    }

    const parsed = parseCitation(citationText);
    const summary = summarizeParsedCitation(parsed);

    if (summary.extractedLabels.length > 0) {
      onApply(parsed);
    }

    setResultMessage(summary.summaryText);
  };

  return (
    <div className="mt-3 rounded-lg border border-neutral-200 bg-white">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-red-600 transition-colors hover:bg-red-50/70"
      >
        <span>인용문으로 자동 채우기</span>
        {isOpen ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="border-t border-neutral-200 p-3">
          <textarea
            value={citationText}
            onChange={(e) => {
              setCitationText(e.target.value);
              if (resultMessage) setResultMessage(null);
            }}
            rows={3}
            placeholder={CITATION_PLACEHOLDER}
            className="w-full resize-y rounded-lg border border-neutral-300 bg-neutral-50/50 px-2.5 py-2 text-xs leading-relaxed text-black placeholder:text-neutral-400 focus:border-red-600 focus:bg-white focus:ring-2 focus:ring-red-100 focus:outline-none"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {resultMessage ? (
              <p
                role="status"
                className="min-w-0 flex-1 text-[11px] font-medium text-neutral-800"
              >
                {resultMessage}
              </p>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={handleApply}
              className="inline-flex shrink-0 items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 active:bg-red-800"
            >
              서지정보 적용
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function PdfUploadPanel({
  papers,
  isParsing,
  uploadError,
  onFilesSelected,
  onUpdateBibliography,
  onUpdateStartPage,
  onApplyParsedCitation,
  onRemovePaper,
}: PdfUploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      e.target.value = "";
    }
  };

  return (
    <section
      aria-label="PDF 업로드 영역"
      className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs"
    >
      <h2 className="text-base font-semibold tracking-tight text-black">
        PDF 업로드
      </h2>

      {/* Drag & Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-all ${
          isDragging
            ? "border-red-600 bg-red-50/70"
            : "border-neutral-300 bg-neutral-50/60 hover:border-red-500 hover:bg-red-50/30"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={handleInputChange}
          className="hidden"
          aria-label="PDF 파일 선택"
        />

        <div
          className={`mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
            isDragging
              ? "border-red-200 bg-red-100 text-red-600"
              : "border-neutral-200 bg-white text-black group-hover:border-red-200 group-hover:text-red-600"
          }`}
        >
          {isParsing ? (
            <Loader2 className="h-5 w-5 animate-spin text-red-600" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
        </div>

        <p className="text-sm font-medium text-black">
          {isParsing
            ? "PDF 처리 중..."
            : "PDF 파일을 드래그 앤 드롭하거나 클릭하여 선택"}
        </p>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Uploaded Paper Cards */}
      {papers.length > 0 && (
        <div className="flex flex-col gap-3.5">
          {papers.map((paper) => (
            <article
              key={paper.id}
              className={`rounded-xl border p-4 transition-colors ${
                paper.isScanned
                  ? "border-red-300 bg-red-50/40"
                  : "border-neutral-200 bg-neutral-50/60"
              }`}
            >
              {/* Card Header */}
              <div className="flex items-center justify-between gap-2">
                <p
                  className="min-w-0 flex-1 truncate text-xs font-semibold text-black"
                  title={paper.fileName}
                >
                  {paper.fileName}
                </p>

                <button
                  type="button"
                  onClick={() => onRemovePaper(paper.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-black transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                  aria-label={`${paper.fileName} 삭제`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>삭제</span>
                </button>
              </div>

              {/* Scanned Image PDF Notice */}
              {paper.isScanned && (
                <div
                  role="status"
                  className="mt-3 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>스캔 이미지 PDF는 텍스트 인식이 지원되지 않습니다</span>
                </div>
              )}

              {/* Collapsible Auto-Fill from Citation */}
              <CitationAutoFillBox
                onApply={(parsed) => onApplyParsedCitation(paper.id, parsed)}
              />

              {/* Editable Bibliography & Start Page Inputs */}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-medium text-neutral-700">
                    제목
                  </span>
                  <input
                    type="text"
                    value={paper.bibliography.title}
                    onChange={(e) =>
                      onUpdateBibliography(paper.id, "title", e.target.value)
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-black focus:border-red-600 focus:ring-2 focus:ring-red-100 focus:outline-none"
                  />
                </label>

                <label>
                  <span className="mb-1 block text-[11px] font-medium text-neutral-700">
                    저자
                  </span>
                  <input
                    type="text"
                    value={paper.bibliography.author}
                    onChange={(e) =>
                      onUpdateBibliography(paper.id, "author", e.target.value)
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-black focus:border-red-600 focus:ring-2 focus:ring-red-100 focus:outline-none"
                  />
                </label>

                <label>
                  <span className="mb-1 block text-[11px] font-medium text-neutral-700">
                    연도
                  </span>
                  <input
                    type="text"
                    value={paper.bibliography.year}
                    onChange={(e) =>
                      onUpdateBibliography(paper.id, "year", e.target.value)
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-black tabular-nums focus:border-red-600 focus:ring-2 focus:ring-red-100 focus:outline-none"
                  />
                </label>

                <label className="sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-medium text-neutral-700">
                    학술지/출판 정보
                  </span>
                  <input
                    type="text"
                    value={paper.bibliography.journal}
                    onChange={(e) =>
                      onUpdateBibliography(paper.id, "journal", e.target.value)
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-black focus:border-red-600 focus:ring-2 focus:ring-red-100 focus:outline-none"
                  />
                </label>

                <label className="sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-medium text-neutral-700">
                    시작 쪽수
                  </span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={paper.startPage}
                    onChange={(e) => {
                      const parsed = Number.parseInt(e.target.value, 10);
                      onUpdateStartPage(
                        paper.id,
                        Number.isFinite(parsed) && parsed >= 1 ? parsed : 1
                      );
                    }}
                    className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-black tabular-nums focus:border-red-600 focus:ring-2 focus:ring-red-100 focus:outline-none sm:w-32"
                  />
                </label>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
