"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  BookOpenCheck,
  FolderOpen,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
} from "lucide-react";
import { parsePdfFile } from "@/lib/pdf-parser";
import { normalizeQueryText, searchCitations } from "@/lib/search-engine";
import {
  deleteWorkspaceFromStorage,
  getSavedWorkspacesServerSnapshot,
  getSavedWorkspacesSnapshot,
  saveWorkspaceToStorage,
  subscribeSavedWorkspaces,
  type StorageMutationResult,
} from "@/lib/storage";
import type {
  BibliographyInfo,
  CitationStyle,
  FootnoteEntry,
  SavedWorkspaceRecord,
  SearchResult,
  UploadedPaper,
} from "@/lib/types";
import type { ParsedCitation } from "@/utils/parseCitation";
import { CitationOutputPanel } from "./CitationOutputPanel";
import { PdfUploadPanel } from "./PdfUploadPanel";
import { SearchResultsPanel } from "./SearchResultsPanel";
import { StorageModal, type StorageModalMode } from "./StorageModal";

export function DfindWorkspace() {
  const [papers, setPapers] = useState<UploadedPaper[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [draftInput, setDraftInput] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [footnotes, setFootnotes] = useState<FootnoteEntry[]>([]);

  const [citationStyle, setCitationStyle] = useState<CitationStyle>("korean");
  const [useRepeatShorthand, setUseRepeatShorthand] = useState(true);

  const savedRecords = useSyncExternalStore(
    subscribeSavedWorkspaces,
    getSavedWorkspacesSnapshot,
    getSavedWorkspacesServerSnapshot
  );

  const [storageModalOpen, setStorageModalOpen] = useState(false);
  const [storageModalMode, setStorageModalMode] =
    useState<StorageModalMode>("save");

  const handleOpenStorageModal = useCallback((mode: StorageModalMode) => {
    setStorageModalMode(mode);
    setStorageModalOpen(true);
  }, []);

  const currentPayload = useMemo(
    () => ({
      papers,
      draftInput,
      footnotes,
      citationStyle,
      useRepeatShorthand,
    }),
    [papers, draftInput, footnotes, citationStyle, useRepeatShorthand]
  );

  const handleSaveNewWorkspace = useCallback(
    (name: string): StorageMutationResult => {
      return saveWorkspaceToStorage(name, currentPayload);
    },
    [currentPayload]
  );

  const handleLoadWorkspace = useCallback((record: SavedWorkspaceRecord) => {
    setPapers(record.papers);
    setDraftInput(record.draftInput);
    setFootnotes(record.footnotes);
    setCitationStyle(record.citationStyle);
    setUseRepeatShorthand(record.useRepeatShorthand);
    setUploadError(null);

    const cleaned = normalizeQueryText(record.draftInput);
    const searchable = record.papers.filter((p) => !p.isScanned);
    if (cleaned && searchable.length > 0) {
      setSearchResults(searchCitations(cleaned, searchable));
      setHasSearched(true);
    } else {
      setSearchResults([]);
      setHasSearched(false);
    }
  }, []);

  const handleDeleteWorkspace = useCallback(
    (recordId: string): StorageMutationResult => {
      return deleteWorkspaceFromStorage(recordId);
    },
    []
  );

  const handleFilesSelected = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const pdfFiles = files.filter(
      (f) =>
        f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );

    if (pdfFiles.length === 0) {
      setUploadError("PDF 파일만 업로드할 수 있습니다.");
      return;
    }

    setUploadError(null);
    setIsParsing(true);

    const parsedPapers: UploadedPaper[] = [];
    const failedFiles: string[] = [];

    for (const file of pdfFiles) {
      try {
        const paper = await parsePdfFile(file);
        parsedPapers.push(paper);
      } catch {
        failedFiles.push(file.name);
      }
    }

    if (parsedPapers.length > 0) {
      setPapers((prev) => [...prev, ...parsedPapers]);
    }

    if (failedFiles.length > 0) {
      setUploadError(`PDF를 읽지 못했습니다: ${failedFiles.join(", ")}`);
    }

    setIsParsing(false);
  }, []);

  const handleUpdateBibliography = useCallback(
    (paperId: string, field: keyof BibliographyInfo, value: string) => {
      setPapers((prev) =>
        prev.map((paper) =>
          paper.id === paperId
            ? {
                ...paper,
                bibliography: {
                  ...paper.bibliography,
                  [field]: value,
                },
              }
            : paper
        )
      );
    },
    []
  );

  const handleUpdateStartPage = useCallback(
    (paperId: string, startPage: number) => {
      setPapers((prev) =>
        prev.map((paper) =>
          paper.id === paperId ? { ...paper, startPage } : paper
        )
      );
    },
    []
  );

  const handleApplyParsedCitation = useCallback(
    (paperId: string, parsed: ParsedCitation) => {
      setPapers((prev) =>
        prev.map((paper) => {
          if (paper.id !== paperId) return paper;
          return {
            ...paper,
            startPage:
              parsed.startPage !== undefined && parsed.startPage >= 1
                ? parsed.startPage
                : paper.startPage,
            bibliography: {
              title: parsed.title || paper.bibliography.title,
              author: parsed.author || paper.bibliography.author,
              journal: parsed.journal || paper.bibliography.journal,
              year: parsed.year || paper.bibliography.year,
            },
          };
        })
      );
    },
    []
  );

  const handleRemovePaper = useCallback((paperId: string) => {
    setPapers((prev) => prev.filter((p) => p.id !== paperId));
    setSearchResults((prev) => prev.filter((r) => r.paperId !== paperId));
  }, []);

  const handleSearch = useCallback(() => {
    const cleaned = normalizeQueryText(draftInput);
    if (!cleaned) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }

    const searchablePapers = papers.filter((p) => !p.isScanned);
    const ranked = searchCitations(cleaned, searchablePapers);
    setSearchResults(ranked);
    setHasSearched(true);
  }, [draftInput, papers]);

  const handleReset = useCallback(() => {
    setDraftInput("");
    setSearchResults([]);
    setHasSearched(false);
    setFootnotes([]);
  }, []);

  const handleAddFootnote = useCallback(
    (result: SearchResult, paper: UploadedPaper) => {
      const id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `fn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const newEntry: FootnoteEntry = {
        id,
        paperId: paper.id,
        pdfPage: result.pdfPage,
        quote: result.sentence,
        fallbackBibliography: { ...paper.bibliography },
        fallbackStartPage: paper.startPage,
      };

      setFootnotes((prev) => [...prev, newEntry]);
    },
    []
  );

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-neutral-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-xs">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-black">
              인용문 탐색/각주 생성기
            </h1>
          </div>

          <div
            role="note"
            className="inline-flex items-center gap-2 self-start rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-medium text-neutral-900 lg:self-auto"
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-red-600" />
            <span>
              모든 PDF 파일은 브라우저 메모리에서만 처리되며 외부 서버로 전송하지 않습니다
            </span>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Column: PDF Upload */}
          <div className="lg:col-span-5">
            <PdfUploadPanel
              papers={papers}
              isParsing={isParsing}
              uploadError={uploadError}
              onFilesSelected={handleFilesSelected}
              onUpdateBibliography={handleUpdateBibliography}
              onUpdateStartPage={handleUpdateStartPage}
              onApplyParsedCitation={handleApplyParsedCitation}
              onRemovePaper={handleRemovePaper}
            />
          </div>

          {/* Right Column: Search Area, Results, Draft Preview, Footnotes & Bibliography */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            {/* Citation Search Area */}
            <section
              aria-label="인용문 탐색 영역"
              className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight text-black">
                  인용문 탐색
                </h2>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenStorageModal("save")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-black shadow-2xs transition-colors hover:border-black hover:bg-neutral-100"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>저장</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenStorageModal("load")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-black shadow-2xs transition-colors hover:border-black hover:bg-neutral-100"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>불러오기</span>
                  </button>
                </div>
              </div>

              <div className="mt-3.5">
                <textarea
                  value={draftInput}
                  onChange={(e) => setDraftInput(e.target.value)}
                  rows={4}
                  placeholder="초안 문단이나 키워드를 입력하세요"
                  className="w-full resize-y rounded-xl border border-neutral-300 bg-neutral-50/50 px-3.5 py-3 text-sm leading-relaxed text-black placeholder:text-neutral-400 focus:border-red-600 focus:bg-white focus:ring-2 focus:ring-red-100 focus:outline-none"
                />
              </div>

              <div className="mt-3.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:border-black hover:bg-neutral-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>초기화</span>
                </button>
                <button
                  type="button"
                  onClick={handleSearch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700 active:bg-red-800"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>인용문 탐색</span>
                </button>
              </div>
            </section>

            {/* Ranked Citation Results */}
            <SearchResultsPanel
              results={searchResults}
              hasSearched={hasSearched}
              papers={papers}
              onAddFootnote={handleAddFootnote}
            />

            {/* Draft Preview, Footnotes & Sorted Bibliography */}
            <CitationOutputPanel
              draftText={draftInput}
              footnotes={footnotes}
              papers={papers}
              citationStyle={citationStyle}
              useRepeatShorthand={useRepeatShorthand}
              onChangeCitationStyle={setCitationStyle}
              onToggleRepeatShorthand={setUseRepeatShorthand}
            />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-10 border-t border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <p className="inline-flex items-center gap-1.5 text-xs text-neutral-600">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-red-600" />
            <span>
              업로드한 PDF는 브라우저 내에서만 처리되며 외부 서버로 전송되지 않습니다.
            </span>
          </p>

          <p className="text-xs font-medium tracking-tight text-neutral-500">
            Copyright dfind by 전현욱
          </p>
        </div>
      </footer>

      {/* LocalStorage Save / Load Modal */}
      <StorageModal
        isOpen={storageModalOpen}
        mode={storageModalMode}
        onClose={() => setStorageModalOpen(false)}
        records={savedRecords}
        onSaveNew={handleSaveNewWorkspace}
        onLoadRecord={handleLoadWorkspace}
        onDeleteRecord={handleDeleteWorkspace}
      />
    </div>
  );
}
