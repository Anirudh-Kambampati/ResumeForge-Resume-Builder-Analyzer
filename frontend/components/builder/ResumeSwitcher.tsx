"use client";

import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useResumeStore } from "@/store/resumeStore";
import { mockResume } from "@/mocks/mockResume";
import { copyOf, deleteActive, openAsNew, readLibrary, resumeName, switchTo } from "@/lib/resumeLibrary";
import type { Resume } from "@/types/resume";

export default function ResumeSwitcher() {
  const resume = useResumeStore((s) => s.resume);
  const setResume = useResumeStore((s) => s.setResume);
  // Read on each render: every change below also changes `resume`
  const others = readLibrary();

  const run = (change: () => Resume) => {
    try {
      setResume(change());
    } catch {
      window.alert("Your browser's storage is full or blocked, so nothing was changed.");
    }
  };

  const rename = () => {
    const name = window.prompt("Name this resume", resumeName(resume));
    if (name !== null) setResume({ ...resume, name: name.trim() });
  };

  const remove = () => {
    if (!window.confirm(`Delete "${resumeName(resume)}"? This cannot be undone.`)) return;
    run(() => deleteActive(copyOf(mockResume)));
  };

  const actions = [
    { label: "New resume", Icon: Plus, onClick: () => run(() => openAsNew(resume, copyOf(mockResume, "New resume"))) },
    {
      label: "Duplicate resume",
      Icon: Copy,
      onClick: () => run(() => openAsNew(resume, copyOf(resume, `${resumeName(resume)} (copy)`))),
    },
    { label: "Rename resume", Icon: Pencil, onClick: rename },
    { label: "Delete resume", Icon: Trash2, onClick: remove },
  ];

  return (
    <div className="mb-4 space-y-2">
      <label htmlFor="resume-switcher" className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
        My resumes
      </label>
      <select
        id="resume-switcher"
        value="active"
        onChange={(e) => run(() => switchTo(resume, Number(e.target.value)))}
        className="w-full rounded-lg border border-white/10 bg-card px-2 py-1.5 text-sm text-white"
      >
        <option value="active">{resumeName(resume)}</option>
        {others.map((r, i) => (
          <option key={i} value={i}>
            {resumeName(r)}
          </option>
        ))}
      </select>
      <div className="flex gap-1">
        {actions.map(({ label, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            aria-label={label}
            title={label}
            className="flex flex-1 justify-center rounded-lg border border-white/10 py-1.5 text-zinc-400 transition hover:bg-white/5 hover:text-white"
          >
            <Icon size={14} />
          </button>
        ))}
      </div>
    </div>
  );
}
