"use client";

import { AlertTriangle, X } from "lucide-react";
import UseOwnKeyLink from "@/components/ai/UseOwnKeyLink";
import { ApiError } from "@/lib/api";
import { normalizeError } from "@/lib/errorHelper";
import { useResumeStore } from "@/store/resumeStore";

export const panelError = (e: unknown) =>
  e instanceof TypeError
    ? "Could not connect to the server. Make sure the backend is running."
    : e instanceof ApiError
      ? e.message
      : normalizeError(e);

/** Header, job description box and error line shared by the writing tools. */
export default function PanelShell({
  title,
  hint,
  error,
  onClose,
  children,
}: {
  title: string;
  hint: string;
  error: string | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const resume = useResumeStore((s) => s.resume);
  const setResume = useResumeStore((s) => s.setResume);

  return (
    <aside className="flex h-full flex-col bg-panel">
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-zinc-400 transition hover:bg-white/5 hover:text-white"
        >
          <X size={16} /> Close
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-zinc-400">{hint}</span>
            <textarea
              value={resume.jobDescription ?? ""}
              onChange={(e) => setResume({ ...resume, jobDescription: e.target.value })}
              rows={6}
              maxLength={20000}
              placeholder="Paste the job description"
              className="w-full rounded-xl border border-white/10 bg-card p-3 text-xs text-zinc-200"
            />
          </label>
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-300">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>
                {error}
                <UseOwnKeyLink className="mt-2 flex" />
              </span>
            </div>
          )}
          {children}
        </div>
      </div>
    </aside>
  );
}
