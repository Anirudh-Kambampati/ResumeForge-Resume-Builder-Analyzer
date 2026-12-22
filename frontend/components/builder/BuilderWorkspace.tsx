"use client";

import { useEffect, useState } from "react";
import BuilderSidebar from "./BuilderSidebar";
import BuilderTopbar from "./BuilderTopbar";
import BuilderEditor from "./BuilderEditor";
import BuilderPreview from "./BuilderPreview";
import OptimizePanel from "./OptimizePanel";
import CoverLetterPanel from "./CoverLetterPanel";
import AnalysisPanel from "./AnalysisPanel";
import ForgeLoader from "@/components/ui/ForgeLoader";

import { useResumeStore } from "@/store/resumeStore";
import { getLayoutSections } from "@/config/layouts";
import type { Resume } from "@/types/resume";

/**
 * Ensure every section item in the resume has an enabled field.
 * Catches edge cases where imported data arrives without it.
 */
function ensureEnabledFields(resume: Resume): Resume {
  return {
    ...resume,
    experience: (resume.experience || []).map((e) => ({ ...e, enabled: e.enabled ?? true })),
    education: (resume.education || []).map((e) => ({ ...e, enabled: e.enabled ?? true })),
    projects: (resume.projects || []).map((p) => ({ ...p, enabled: p.enabled ?? true })),
    research: (resume.research || []).map((r) => ({ ...r, enabled: r.enabled ?? true })),
    publications: (resume.publications || []).map((p) => ({ ...p, enabled: p.enabled ?? true })),
    achievements: (resume.achievements || []).map((a) => ({ ...a, enabled: a.enabled ?? true })),
    certifications: (resume.certifications || []).map((c) => ({ ...c, enabled: c.enabled ?? true })),
    languages: (resume.languages || []).map((l) => ({ ...l, enabled: l.enabled ?? true })),
  };
}

type BuilderPanel = "analyze" | "optimize" | "letter";

const TABS = [
  { id: "edit", label: "Edit" },
  { id: "preview", label: "Preview" },
  { id: "analyze", label: "Analyze" },
  { id: "optimize", label: "Optimize" },
  { id: "letter", label: "Cover letter" },
] as const;

export default function BuilderWorkspace() {
  const {
    resume,
    setResume,
    selectedSection,
    setSelectedSection,
    resetResume,
  } = useResumeStore();

  const [saveStatus, setSaveStatus] = useState<"Saved" | "Saving...">("Saved");
  // Which tool is open; null means the preview
  const [panel, setPanel] = useState<BuilderPanel | null>(null);
  // Below lg the sidebar becomes a drawer and editor/preview share one column
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");

  // Track whether the initial localStorage load has completed.
  // Until it completes, the store may hold stale mock data, so we
  // defer rendering the editor + preview.  This ensures all child
  // useState initializers capture the real imported data on mount.
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  // 1. Load from LocalStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("resumeforge-resume");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && parsed.id) {
          // Backward compatibility: migrate old fields and ensure defaults
          const patched: Resume = (() => {
            const p = { ...parsed };

            // profile.title (string) → profile.titles (string[])
            if (p.profile) {
              if (typeof p.profile.title === "string" && !Array.isArray(p.profile.titles)) {
                p.profile.titles = p.profile.title.trim() ? [p.profile.title.trim()] : [];
              }
              delete p.profile.title;
            }

            return {
              template: "ats",
              layout: "ats",
              sectionOrder: [...getLayoutSections("ats")],
              ...p,
            };
          })();
          setResume(ensureEnabledFields(patched));
        }
      } catch (e) {
        console.error("Failed to parse saved resume from localStorage", e);
      }
    }
    // Mark load as complete so the editor/preview can mount with
    // the correct data (from localStorage or the store default).
    // localStorage only exists on the client, so this has to happen after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInitialLoadDone(true);
  }, [setResume]);

  // 2. Autosave with debounce of 500ms when resume updates
  useEffect(() => {
    if (!initialLoadDone) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaveStatus("Saving...");
    const timeout = setTimeout(() => {
      try {
        localStorage.setItem("resumeforge-resume", JSON.stringify(resume));
        setSaveStatus("Saved");
      } catch (e) {
        console.error("Failed to save resume to localStorage", e);
      }
    }, 500);

    return () => clearTimeout(timeout);
  }, [resume, initialLoadDone]);

  // 3. Show nothing until initial data is ready
  if (!initialLoadDone) {
    return (
      <main className="flex h-dvh items-center justify-center bg-app">
        <ForgeLoader label="Loading resume…" />
      </main>
    );
  }

  return (
    <main id="builder-workspace" className="flex h-dvh overflow-hidden bg-app text-white print:overflow-visible print:h-auto">

      {/* Mobile drawer backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden print:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar - static on lg+, slide-in drawer below; hidden when printing */}
      <div
        className={`print:hidden fixed inset-y-0 left-0 z-40 flex shrink-0 transition-transform duration-300 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <BuilderSidebar
          selectedSection={selectedSection}
          setSelectedSection={(section) => {
            setSelectedSection(section);
            setSidebarOpen(false);
            setMobileView("edit");
            setPanel(null); // bring the editor back
          }}
        />
      </div>

      {/* Main content area */}
      <div className="flex flex-1 flex-col overflow-hidden print:overflow-visible print:h-auto">

        {/* Topbar - hidden when printing */}
        <div className="print:hidden">
          <BuilderTopbar
            resetResume={() => {
              if (window.confirm("Are you sure you want to reset your resume to default values? All current progress will be lost.")) {
                resetResume();
                // Ensure local storage is immediately updated
                localStorage.removeItem("resumeforge-resume");
              }
            }}
            saveStatus={saveStatus}
            fullName={resume.profile?.fullName}
            onOpenSidebar={() => setSidebarOpen(true)}
          />
        </div>

        {/* Views of the right-hand side; small screens also switch to the editor here */}
        <nav aria-label="Builder views" className="flex gap-1 overflow-x-auto border-b border-white/10 bg-app p-2 xl:pl-[488px] print:hidden">
          {TABS.map(({ id, label }) => {
            const active = panel ? id === panel : id === mobileView;
            // On large screens the editor is always there, so "edit" means the preview is showing
            const activeLarge = !panel && id === "preview";
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === "edit" || id === "preview") {
                    setPanel(null);
                    setMobileView(id);
                  } else {
                    setPanel(id);
                  }
                }}
                aria-current={active ? "page" : undefined}
                className={`flex-auto whitespace-nowrap rounded-lg px-1 py-1.5 text-xs font-medium transition sm:px-3 sm:text-sm lg:flex-none ${
                  id === "edit" ? "lg:hidden" : ""
                } ${active ? "bg-white/[0.08] text-white" : "text-zinc-500 hover:text-zinc-300"} ${
                  activeLarge ? "lg:bg-white/[0.08] lg:text-white" : ""
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Workspace Body */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[480px_1fr] print:block print:overflow-visible print:h-auto">

          {/* Editor Panel - hidden when printing */}
          <div
            className={`overflow-y-auto border-r border-white/10 bg-panel print:hidden ${
              panel === "optimize" ? "hidden" : panel || mobileView === "preview" ? "hidden lg:block" : ""
            }`}
          >
            <BuilderEditor
              key={resume.id}
              resume={resume}
              setResume={setResume}
              selectedSection={selectedSection}
            />
          </div>

          {/* Preview Panel - full width on print. Analysis and cover letter take
              over this area on screen; Optimize takes the editor's place instead
              so accepted changes show here. The preview always prints. */}
          <div
            className={`overflow-auto bg-canvas print:block print:bg-paper print:overflow-visible print:h-auto ${
              panel === "optimize"
                ? "hidden lg:block"
                : panel
                  ? "hidden"
                  : mobileView === "edit"
                    ? "hidden lg:block"
                    : ""
            }`}
          >
            <BuilderPreview
              resume={resume}
              selectedSection={selectedSection}
            />
          </div>

          {/* Tools — kept mounted while closed so results survive */}
          {/* Keyed by resume so results never carry over to another saved resume */}
          <div key={resume.id} className={`overflow-hidden print:hidden ${
              panel === "optimize" ? "border-r border-white/10 lg:order-first" : panel ? "" : "hidden"
            }`}>
            <div className={`h-full ${panel === "analyze" ? "" : "hidden"}`}>
              <AnalysisPanel onClose={() => setPanel(null)} />
            </div>
            <div className={`h-full ${panel === "optimize" ? "" : "hidden"}`}>
              <OptimizePanel onClose={() => setPanel(null)} />
            </div>
            <div className={`h-full ${panel === "letter" ? "" : "hidden"}`}>
              <CoverLetterPanel onClose={() => setPanel(null)} />
            </div>
          </div>

        </div>

      </div>

    </main>
  );
}