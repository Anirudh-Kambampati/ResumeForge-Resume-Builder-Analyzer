"use client";

import { useState } from "react";
import { Check, Sparkles, Undo2 } from "lucide-react";
import ForgeLoader from "@/components/ui/ForgeLoader";
import PanelShell, { panelError } from "./PanelShell";
import { apiPostJson } from "@/lib/api";
import { locationLabel, readText, writeText, type TextLocation } from "@/lib/analysis";
import { rewritableLines } from "@/lib/resumeText";
import { useResumeStore } from "@/store/resumeStore";

type Suggestion = { loc: TextLocation; original: string; reason: string; options: string[] };

export default function OptimizePanel({ onClose }: { onClose: () => void }) {
  const resume = useResumeStore((s) => s.resume);
  const setResume = useResumeStore((s) => s.setResume);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);

  const run = async () => {
    const lines = rewritableLines(resume).slice(0, 80);
    if (!lines.length) return setError("Add a summary or some bullet points first.");
    setLoading(true);
    setError(null);
    try {
      const data = await apiPostJson<{ suggestions: { index: number; reason: string; options: string[] }[] }>(
        "/api/optimize",
        { lines: lines.map((l) => l.text), job_description: resume.jobDescription ?? "" },
      );
      setSuggestions(
        data.suggestions.map((s) => ({
          loc: lines[s.index].loc,
          original: lines[s.index].text,
          reason: s.reason,
          options: s.options,
        })),
      );
    } catch (e) {
      setError(panelError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <PanelShell title="Optimize" hint="Job to optimize for (optional)" error={error} onClose={onClose}>
      {loading ? (
        <ForgeLoader label="Writing suggestions…" />
      ) : (
        <button
          type="button"
          onClick={run}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-blue-500"
        >
          <Sparkles size={15} /> {suggestions ? "Get new suggestions" : "Suggest improvements"}
        </button>
      )}

      {suggestions?.length === 0 && (
        <p className="text-xs text-zinc-500">No safe improvements came back. Try again.</p>
      )}

      {suggestions?.map((s, i) => {
        const current = readText(resume, s.loc);
        const accepted = current !== undefined && s.options.includes(current);
        // Hand-edited since the suggestion was made: don't overwrite it
        const changed = !accepted && current !== s.original;
        return (
          <div key={i} className="space-y-2 rounded-xl border border-white/10 bg-card p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
              {locationLabel(resume, s.loc)}
            </p>
            <p className="text-xs italic text-zinc-500">{s.original}</p>
            {s.reason && <p className="text-[11px] text-zinc-600">{s.reason}</p>}
            {s.options.map((option) => (
              <button
                key={option}
                type="button"
                disabled={changed}
                aria-pressed={current === option}
                onClick={() => setResume(writeText(resume, s.loc, option))}
                className={`flex w-full items-start gap-2 rounded-lg border p-2 text-left text-xs text-zinc-200 transition disabled:opacity-40 ${
                  current === option ? "border-green-500/60 bg-green-500/10" : "border-white/10 hover:bg-white/5"
                }`}
              >
                <Check size={13} className={`mt-0.5 shrink-0 ${current === option ? "text-green-400" : "text-zinc-600"}`} />
                {option}
              </button>
            ))}
            {accepted && (
              <button
                type="button"
                onClick={() => setResume(writeText(resume, s.loc, s.original))}
                className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
              >
                <Undo2 size={12} /> Undo
              </button>
            )}
            {changed && <p className="text-[11px] text-amber-300">You edited this line, so these no longer apply.</p>}
          </div>
        );
      })}
    </PanelShell>
  );
}
