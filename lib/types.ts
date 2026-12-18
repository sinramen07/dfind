export type CitationStyle = "korean" | "apa" | "chicago";

export interface BibliographyInfo {
  title: string;
  author: string;
  journal: string;
  year: string;
}

export interface PdfPageText {
  pdfPage: number;
  text: string;
}

export interface UploadedPaper {
  id: string;
  fileName: string;
  fileSize: number;
  numPages: number;
  startPage: number;
  bibliography: BibliographyInfo;
  pages: PdfPageText[];
  totalChars: number;
  isScanned: boolean;
  uploadedAt: number;
}

export interface SearchResult {
  id: string;
  paperId: string;
  pdfPage: number;
  sentence: string;
  score: number;
  matchedTerms: string[];
}

export interface FootnoteEntry {
  id: string;
  paperId: string;
  pdfPage: number;
  quote: string;
  fallbackBibliography: BibliographyInfo;
  fallbackStartPage: number;
}

export interface SavedWorkspacePayload {
  papers: UploadedPaper[];
  draftInput: string;
  footnotes: FootnoteEntry[];
  citationStyle: CitationStyle;
  useRepeatShorthand: boolean;
}

export interface SavedWorkspaceRecord extends SavedWorkspacePayload {
  id: string;
  name: string;
  savedAt: string;
}
