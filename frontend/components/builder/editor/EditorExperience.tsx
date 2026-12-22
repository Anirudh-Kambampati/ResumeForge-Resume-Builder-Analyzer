"use client";

import { useState } from "react";
import { Resume, Experience } from "@/types/resume";
import { Plus, Trash, Sparkles, ChevronDown, ChevronUp, Check, X, AlertCircle } from "lucide-react";
import ForgeLoader from "@/components/ui/ForgeLoader";
import MoveButtons, { moveItem } from "@/components/ui/MoveButtons";
import { normalizeError } from "@/lib/errorHelper";
import { apiPostJson } from "@/lib/api";
import ClearableInput from "@/components/ui/ClearableInput";
import ClearableTextarea from "@/components/ui/ClearableTextarea";

type Props = {
  resume: Resume;
  setResume: (resume: Resume) => void;
};

export default function EditorExperience({ resume, setResume }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  
  // AI improvement states
  const [improvingIdx, setImprovingIdx] = useState<{ itemId: string; bulletIdx: number } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<{ itemId: string; bulletIdx: number; text: string } | null>(null);

  const updateExperiences = (experiences: Experience[]) => {
    setResume({
      ...resume,
      experience: experiences,
    });
  };

  const addExperience = () => {
    const newId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `exp-${Date.now()}`;
    const newJob: Experience = {
      id: newId,
      enabled: true,
      company: "",
      role: "",
      location: "",
      startDate: "",
      endDate: "",
      currentlyWorking: false,
      bullets: [""],
    };
    updateExperiences([...resume.experience, newJob]);
    setExpandedId(newId);
  };

  const removeExperience = (id: string) => {
    updateExperiences(resume.experience.filter((exp) => exp.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const updateField = (id: string, field: keyof Experience, value: string | boolean | string[]) => {
    const updated = resume.experience.map((exp) => {
      if (exp.id === id) {
        // If currentlyWorking is true, clear endDate
        if (field === "currentlyWorking" && value === true) {
          return { ...exp, currentlyWorking: true, endDate: "" };
        }
        return { ...exp, [field]: value };
      }
      return exp;
    });
    updateExperiences(updated);
  };

  const updateBullet = (itemId: string, bulletIdx: number, text: string) => {
    const updated = resume.experience.map((exp) => {
      if (exp.id === itemId) {
        const newBullets = [...exp.bullets];
        newBullets[bulletIdx] = text;
        return { ...exp, bullets: newBullets };
      }
      return exp;
    });
    updateExperiences(updated);
  };

  const addBullet = (itemId: string) => {
    const updated = resume.experience.map((exp) => {
      if (exp.id === itemId) {
        return { ...exp, bullets: [...exp.bullets, ""] };
      }
      return exp;
    });
    updateExperiences(updated);
  };

  const removeBullet = (itemId: string, bulletIdx: number) => {
    const updated = resume.experience.map((exp) => {
      if (exp.id === itemId) {
        const newBullets = exp.bullets.filter((_, idx) => idx !== bulletIdx);
        // Keep at least one bullet
        return { ...exp, bullets: newBullets.length ? newBullets : [""] };
      }
      return exp;
    });
    updateExperiences(updated);
  };

  const handleImproveBullet = async (itemId: string, bulletIdx: number, currentText: string, jobRole: string, companyName: string) => {
    if (!currentText.trim()) return;
    setImprovingIdx({ itemId, bulletIdx });
    setAiError(null);
    setAiSuggestion(null);

    try {
      const data = await apiPostJson<{ improved_text: string }>("/api/improve", {
        type: "bullet",
        text: currentText,
        context: `${jobRole} at ${companyName}`.trim(),
      });
      setAiSuggestion({ itemId, bulletIdx, text: data.improved_text });
    } catch (e: unknown) {
      console.error(e);
      setAiError(normalizeError(e));
    } finally {
      setImprovingIdx(null);
    }
  };

  const applyBulletSuggestion = () => {
    if (aiSuggestion) {
      updateBullet(aiSuggestion.itemId, aiSuggestion.bulletIdx, aiSuggestion.text);
      setAiSuggestion(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-white">Work Experience</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Detail your employment history, roles, and major accomplishments.
          </p>
        </div>
        <button
          onClick={addExperience}
          className="
            flex
            items-center
            gap-1.5
            rounded-xl
            bg-blue-600
            px-4
            py-2
            text-sm
            font-medium
            text-on-accent
            transition
            hover:bg-blue-500
          "
        >
          <Plus size={16} />
          Add Job
        </button>
      </div>

      <div className="space-y-4">
        {resume.experience.map((exp, index) => {
          // Defensive: ensure id is always a valid React key
          const safeId = exp.id || `exp-${index}`;
          const isExpanded = expandedId === safeId;
          // Defensive: ensure enabled is always a boolean (prevents uncontrolled-to-controlled)
          const isEnabled = typeof exp.enabled === "boolean" ? exp.enabled : true;

          return (
            <div
              key={safeId}
              className="
                rounded-xl
                border
                border-white/10
                bg-card/40
                overflow-hidden
                transition-all
                duration-200
              "
            >
              {/* Accordion Header */}
              <div
                onClick={() => setExpandedId(isExpanded ? null : safeId)}
                className="
                  flex
                  items-center
                  justify-between
                  p-4
                  cursor-pointer
                  hover:bg-white/5
                  transition
                "
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => {
                      e.stopPropagation();
                      updateField(safeId, "enabled", e.target.checked);
                    }}
                    className="
                      h-4
                      w-4
                      rounded
                      border-white/10
                      bg-panel
                      text-blue-600
                      focus:ring-blue-500
                    "
                  />
                  <div>
                    <h3 className="font-semibold text-white">
                      {exp.role || "Untitled Role"}
                    </h3>
                    <p className="text-xs text-zinc-500">
                      {exp.company || "No Company"} &bull; {exp.startDate || "Start Date"} —{" "}
                      {exp.currentlyWorking ? "Present" : exp.endDate || "End Date"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <MoveButtons index={index} count={resume.experience.length} onMove={(dir) => updateExperiences(moveItem(resume.experience, index, dir))} />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeExperience(safeId);
                    }}
                    className="
                      p-1.5
                      rounded-lg
                      text-zinc-500
                      hover:text-red-500
                      hover:bg-white/5
                      transition
                    "
                  >
                    <Trash size={16} />
                  </button>
                  {isExpanded ? <ChevronUp size={18} className="text-zinc-400" /> : <ChevronDown size={18} className="text-zinc-400" />}
                </div>
              </div>

              {/* Accordion Content */}
              {isExpanded && (
                <div className="border-t border-white/10 p-5 space-y-4 bg-black/20">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-zinc-400">Company Name</label>
                      <ClearableInput
                        value={exp.company}
                        onChange={(e) => updateField(safeId, "company", e.target.value)}
                        onClear={() => updateField(safeId, "company", "")}
                        placeholder="e.g. Google"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-zinc-400">Role / Title</label>
                      <ClearableInput
                        value={exp.role}
                        onChange={(e) => updateField(safeId, "role", e.target.value)}
                        onClear={() => updateField(safeId, "role", "")}
                        placeholder="e.g. Software Engineer"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-zinc-400">Location</label>
                      <ClearableInput
                        value={exp.location}
                        onChange={(e) => updateField(safeId, "location", e.target.value)}
                        onClear={() => updateField(safeId, "location", "")}
                        placeholder="e.g. Mountain View, CA"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-zinc-400">Start Date</label>
                      <ClearableInput
                        value={exp.startDate}
                        onChange={(e) => updateField(safeId, "startDate", e.target.value)}
                        onClear={() => updateField(safeId, "startDate", "")}
                        placeholder="e.g. Jan 2023"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-zinc-400">End Date</label>
                      <ClearableInput
                        value={exp.endDate}
                        onChange={(e) => updateField(safeId, "endDate", e.target.value)}
                        onClear={() => updateField(safeId, "endDate", "")}
                        disabled={exp.currentlyWorking}
                        placeholder={exp.currentlyWorking ? "Present" : "e.g. Dec 2024"}
                        className="disabled:opacity-40"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id={`curr-${safeId}`}
                      checked={!!exp.currentlyWorking}
                      onChange={(e) => updateField(safeId, "currentlyWorking", e.target.checked)}
                      className="h-4 w-4 rounded border-white/10 bg-panel text-blue-600 focus:ring-blue-500"
                    />
                    <label htmlFor={`curr-${safeId}`} className="text-xs font-medium text-zinc-300 cursor-pointer">
                      I am currently working here
                    </label>
                  </div>

                  {/* Bullets Section */}
                  <div className="border-t border-white/5 pt-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <h4 className="text-sm font-semibold text-zinc-300">Key Achievements / Bullets</h4>
                      <button
                        onClick={() => addBullet(safeId)}
                        className="
                          flex
                          items-center
                          gap-1
                          rounded-lg
                          bg-white/5
                          border
                          border-white/10
                          px-2.5
                          py-1
                          text-xs
                          font-semibold
                          text-zinc-300
                          hover:text-white
                          hover:bg-white/10
                          transition
                        "
                      >
                        <Plus size={12} />
                        Add Bullet
                      </button>
                    </div>

                    <div className="space-y-2">
                      {(exp.bullets || [""]).map((bullet, bulletIdx) => {
                        const isImproving = improvingIdx?.itemId === safeId && improvingIdx?.bulletIdx === bulletIdx;
                        const hasSuggestion = aiSuggestion?.itemId === safeId && aiSuggestion?.bulletIdx === bulletIdx;
                        const bulletText = typeof bullet === "string" ? bullet : "";

                        return (
                          <div key={bulletIdx} className="space-y-2">
                            <div className="flex gap-2">
                              <span className="text-zinc-500 text-sm mt-2.5 font-bold">&bull;</span>
                              <ClearableTextarea
                                value={bulletText}
                                onChange={(e) => updateBullet(safeId, bulletIdx, e.target.value)}
                                onClear={() => updateBullet(safeId, bulletIdx, "")}
                                placeholder="Describe your achievements (e.g. Redesigned frontend layout, improving user conversion rate by 15%)"
                                rows={2}
                                className="flex-1 resize-none"
                              />
                              <div className="flex flex-col gap-1.5 justify-center">
                                <button
                                  onClick={() => handleImproveBullet(safeId, bulletIdx, bulletText, exp.role, exp.company)}
                                  disabled={isImproving || !bulletText.trim()}
                                  title="Improve with AI"
                                  className="
                                    p-2
                                    rounded-lg
                                    bg-blue-600/10
                                    text-blue-400
                                    border
                                    border-blue-500/20
                                    hover:bg-blue-600
                                    hover:text-on-accent
                                    transition
                                    disabled:opacity-40
                                    disabled:hover:bg-blue-600/10
                                    disabled:hover:text-blue-400
                                  "
                                >
                                  <Sparkles size={14} />
                                </button>
                                <button
                                  onClick={() => removeBullet(safeId, bulletIdx)}
                                  className="
                                    p-2
                                    rounded-lg
                                    bg-white/5
                                    text-zinc-500
                                    hover:text-red-500
                                    hover:bg-white/10
                                    transition
                                  "
                                >
                                  <Trash size={14} />
                                </button>
                              </div>
                            </div>

                            {isImproving && (
                              <p className="flex items-center gap-2 text-xs text-blue-400 pl-5"><ForgeLoader className="h-4 w-4" />Improving bullet with AI...</p>
                            )}

                            {hasSuggestion && (
                              <div className="pl-5 pr-2 py-2">
                                <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 space-y-2">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs font-semibold text-blue-400 flex items-center gap-1">
                                      <Sparkles size={10} />
                                      AI Suggestion
                                    </span>
                                    <div className="flex gap-1.5">
                                      <button
                                        onClick={applyBulletSuggestion}
                                        className="bg-blue-600 hover:bg-blue-500 text-on-accent text-xs px-2 py-0.5 rounded transition flex items-center gap-0.5"
                                      >
                                        <Check size={10} /> Apply
                                      </button>
                                      <button
                                        onClick={() => setAiSuggestion(null)}
                                        className="bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-xs p-1 rounded transition"
                                      >
                                        <X size={10} />
                                      </button>
                                    </div>
                                  </div>
                                  <p className="text-xs text-zinc-300 italic">
                                    &quot;{aiSuggestion?.text || ""}&quot;
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {aiError && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-400">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{aiError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
