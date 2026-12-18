"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, FolderOpen, Save, Trash2, X } from "lucide-react";
import {
  formatDefaultSaveName,
  formatSavedTimestamp,
  type StorageMutationResult,
} from "@/lib/storage";
import type { SavedWorkspaceRecord } from "@/lib/types";

export type StorageModalMode = "save" | "load";

interface StorageModalProps {
  isOpen: boolean;
  mode: StorageModalMode;
  onClose: () => void;
  records: SavedWorkspaceRecord[];
  onSaveNew: (name: string) => StorageMutationResult;
  onLoadRecord: (record: SavedWorkspaceRecord) => void;
  onDeleteRecord: (recordId: string) => StorageMutationResult;
}

export function StorageModal({
  isOpen,
  mode,
  onClose,
  records,
  onSaveNew,
  onLoadRecord,
  onDeleteRecord,
}: StorageModalProps) {
  const [saveTitle, setSaveTitle] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const defaultName = formatDefaultSaveName();

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const result = onSaveNew(saveTitle.trim() || defaultName);
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }
    setSaveTitle("");
    onClose();
  };

  const handleDelete = (recordId: string) => {
    setErrorMessage(null);
    const result = onDeleteRecord(recordId);
    if (!result.ok) {
      setErrorMessage(result.message);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "save" ? "저장" : "불러오기"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-black">
            {mode === "save" ? "저장" : "불러오기"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-black"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {errorMessage && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {mode === "save" ? (
            <form onSubmit={handleSaveSubmit} className="flex flex-col gap-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-neutral-800">
                  제목
                </span>
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder={defaultName}
                  autoFocus
                  className="w-full rounded-xl border border-neutral-300 bg-neutral-50/50 px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 focus:border-red-600 focus:bg-white focus:ring-2 focus:ring-red-100 focus:outline-none"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>저장</span>
                </button>
              </div>
            </form>
          ) : records.length === 0 ? (
            <p className="py-8 text-center text-xs text-neutral-500">
              저장된 항목이 없습니다.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {records.map((record) => (
                <li
                  key={record.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/50 px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-black">
                      {record.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-500 tabular-nums">
                      {formatSavedTimestamp(record.savedAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadRecord(record);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>불러오기</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(record.id)}
                      className="inline-flex items-center rounded-lg border border-neutral-300 bg-white p-1.5 text-neutral-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                      aria-label={`${record.name} 삭제`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
