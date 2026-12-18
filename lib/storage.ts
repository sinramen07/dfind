"use client";

import type {
  CitationStyle,
  SavedWorkspacePayload,
  SavedWorkspaceRecord,
} from "./types";

const STORAGE_KEY = "dfind:saved-workspaces:v1";

export type StorageErrorReason = "quota_exceeded" | "unavailable" | "unknown";

export type StorageMutationResult =
  | {
      ok: true;
      records: SavedWorkspaceRecord[];
      savedRecord?: SavedWorkspaceRecord;
    }
  | {
      ok: false;
      reason: StorageErrorReason;
      message: string;
    };

const EMPTY_RECORDS: SavedWorkspaceRecord[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedParsed: SavedWorkspaceRecord[] = EMPTY_RECORDS;

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeSavedWorkspaces(listener: () => void): () => void {
  listeners.add(listener);

  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) {
      cachedRaw = null;
      notifyListeners();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorageEvent);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorageEvent);
    }
  };
}

function isQuotaExceededError(err: unknown): boolean {
  if (typeof DOMException !== "undefined" && err instanceof DOMException) {
    return (
      err.name === "QuotaExceededError" ||
      err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      err.code === 22 ||
      err.code === 1014
    );
  }
  if (err && typeof err === "object" && "name" in err) {
    const name = String((err as { name: unknown }).name);
    if (
      name === "QuotaExceededError" ||
      name === "NS_ERROR_DOM_QUOTA_REACHED"
    ) {
      return true;
    }
  }
  if (err instanceof Error && /quota/i.test(err.message)) {
    return true;
  }
  return false;
}

function isValidCitationStyle(value: unknown): value is CitationStyle {
  return value === "korean" || value === "apa" || value === "chicago";
}

function sanitizeRecord(raw: unknown): SavedWorkspaceRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== "string" || typeof obj.name !== "string") {
    return null;
  }

  const papers = Array.isArray(obj.papers) ? obj.papers : [];
  const footnotes = Array.isArray(obj.footnotes) ? obj.footnotes : [];
  const draftInput = typeof obj.draftInput === "string" ? obj.draftInput : "";
  const citationStyle: CitationStyle = isValidCitationStyle(obj.citationStyle)
    ? obj.citationStyle
    : "korean";
  const useRepeatShorthand =
    typeof obj.useRepeatShorthand === "boolean"
      ? obj.useRepeatShorthand
      : true;
  const savedAt =
    typeof obj.savedAt === "string" ? obj.savedAt : new Date().toISOString();

  return {
    id: obj.id,
    name: obj.name,
    savedAt,
    papers: papers as SavedWorkspaceRecord["papers"],
    draftInput,
    footnotes: footnotes as SavedWorkspaceRecord["footnotes"],
    citationStyle,
    useRepeatShorthand,
  };
}

export function getSavedWorkspacesSnapshot(): SavedWorkspaceRecord[] {
  if (typeof window === "undefined") {
    return EMPTY_RECORDS;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedParsed;
    }

    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_RECORDS;
      return cachedParsed;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedParsed = EMPTY_RECORDS;
      return cachedParsed;
    }

    const sanitized = parsed
      .map(sanitizeRecord)
      .filter((item): item is SavedWorkspaceRecord => item !== null)
      .sort(
        (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
      );

    cachedParsed = sanitized;
    return cachedParsed;
  } catch {
    return EMPTY_RECORDS;
  }
}

export function getSavedWorkspacesServerSnapshot(): SavedWorkspaceRecord[] {
  return EMPTY_RECORDS;
}

function commitRecords(
  nextRecords: SavedWorkspaceRecord[],
  savedRecord?: SavedWorkspaceRecord
): StorageMutationResult {
  if (typeof window === "undefined") {
    return {
      ok: false,
      reason: "unavailable",
      message: "브라우저 저장소를 사용할 수 없습니다.",
    };
  }

  let serialized: string;
  try {
    serialized = JSON.stringify(nextRecords);
  } catch {
    return {
      ok: false,
      reason: "unknown",
      message: "저장 중 오류가 발생했습니다. 기존 데이터는 유지되었습니다.",
    };
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedParsed = nextRecords;
    notifyListeners();
    return { ok: true, records: nextRecords, savedRecord };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return {
        ok: false,
        reason: "quota_exceeded",
        message:
          "브라우저 저장 용량을 초과했습니다. 기존 데이터는 유지되었으며, 불필요한 저장 항목을 삭제한 뒤 다시 시도해 주세요.",
      };
    }

    return {
      ok: false,
      reason: "unavailable",
      message:
        "브라우저 저장소에 접근할 수 없습니다. 기존 데이터는 유지되었습니다.",
    };
  }
}

export function saveWorkspaceToStorage(
  name: string,
  payload: SavedWorkspacePayload
): StorageMutationResult {
  const existing = getSavedWorkspacesSnapshot();
  const trimmedName = name.trim() || formatDefaultSaveName();

  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const record: SavedWorkspaceRecord = {
    id,
    name: trimmedName,
    savedAt: new Date().toISOString(),
    papers: payload.papers,
    draftInput: payload.draftInput,
    footnotes: payload.footnotes,
    citationStyle: payload.citationStyle,
    useRepeatShorthand: payload.useRepeatShorthand,
  };

  const nextRecords = [record, ...existing];
  return commitRecords(nextRecords, record);
}

export function deleteWorkspaceFromStorage(
  recordId: string
): StorageMutationResult {
  const existing = getSavedWorkspacesSnapshot();
  const nextRecords = existing.filter((item) => item.id !== recordId);
  return commitRecords(nextRecords);
}

export function formatDefaultSaveName(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function formatSavedTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
