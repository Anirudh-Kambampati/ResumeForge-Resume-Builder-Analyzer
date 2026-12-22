"use client";

import { useState } from "react";
import { Document, Page, Text, pdf } from "@react-pdf/renderer";
import { Copy, Download, Sparkles } from "lucide-react";
import ForgeLoader from "@/components/ui/ForgeLoader";
import { pdfSafe } from "@/components/report/ReportKit";
import PanelShell, { panelError } from "./PanelShell";
import { apiPostJson } from "@/lib/api";
import { letterFacts, resumeToText } from "@/lib/resumeText";
import { resumeName } from "@/lib/resumeLibrary";
import { useResumeStore } from "@/store/resumeStore";

export default function CoverLetterPanel({ onClose }: { onClose: () => void }) {
  const resume = useResumeStore((s) => s.resume);
  const setResume = useResumeStore((s) => s.setResume);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const letter = resume.coverLetter ?? "";

  const generate = async () => {
    const job = resume.jobDescription?.trim();
    if (!job) return setError("Paste the job description first.");
    if (letter && !window.confirm("Replace the current letter with a new draft?")) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiPostJson<{ letter: string; fact_checked?: boolean }>("/api/cover-letter", {
        resume_text: resumeToText(resume),
        job_description: job,
        ...letterFacts(resume),
      });
      // The resume may have been edited while waiting
      setResume({
        ...useResumeStore.getState().resume,
        coverLetter: data.letter,
        coverLetterUnchecked: data.fact_checked === false,
      });
    } catch (e) {
      setError(panelError(e));
    } finally {
      setLoading(false);
    }
  };

  const download = async () => {
    const blob = await pdf(
      <Document>
        <Page size="A4" style={{ padding: 64, fontSize: 11, lineHeight: 1.5 }}>
          <Text>{pdfSafe(letter)}</Text>
        </Page>
      </Document>,
    ).toBlob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${resumeName(resume).replace(/[^\w-]+/g, "_")}_Cover_Letter.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("The browser blocked copying. Select the text and copy it yourself.");
    }
  };

  const secondary =
    "flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/5";

  return (
    <PanelShell title="Cover letter" hint="Job you are applying for" error={error} onClose={onClose}>
      {loading ? (
        <ForgeLoader label="Writing your letter…" />
      ) : (
        <button
          type="button"
          onClick={generate}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-blue-500"
        >
          <Sparkles size={15} /> {letter ? "Write a new draft" : "Write cover letter"}
        </button>
      )}

      {letter && (
        <>
          {resume.coverLetterUnchecked ? (
            <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
              Not fact-checked: the second check couldn&apos;t run, so this draft is more likely to overstate. Read it
              closely, or write a new draft.
            </p>
          ) : (
            <p className="text-[11px] text-amber-300">Read it before sending: check every claim is true.</p>
          )}
          <textarea
            aria-label="Cover letter text"
            value={letter}
            onChange={(e) => setResume({ ...resume, coverLetter: e.target.value })}
            rows={18}
            className="w-full rounded-xl border border-white/10 bg-card p-4 text-sm leading-relaxed text-zinc-200"
          />
          <div className="flex gap-2">
            <button type="button" onClick={copy} className={secondary}>
              <Copy size={12} /> {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" onClick={download} className={secondary}>
              <Download size={12} /> Download PDF
            </button>
          </div>
        </>
      )}
    </PanelShell>
  );
}
