import type { Resume } from "@/types/resume";
import type { TextLocation } from "@/lib/analysis";

/** The lines the optimizer may rewrite: enabled, non-empty prose. */
export function rewritableLines(resume: Resume): { loc: TextLocation; text: string }[] {
  const lines: { loc: TextLocation; text: string }[] = [];
  const add = (loc: TextLocation, text?: string) => {
    if (text?.trim()) lines.push({ loc, text });
  };
  if (resume.summary?.enabled !== false) add({ kind: "summary" }, resume.summary?.text);
  for (const section of ["experience", "projects", "research"] as const) {
    for (const entry of resume[section] || []) {
      if (entry.enabled === false) continue;
      entry.bullets?.forEach((text, bulletIndex) =>
        add({ kind: "bullet", section, entryId: entry.id, bulletIndex }, text),
      );
    }
  }
  for (const a of resume.achievements || []) {
    if (a.enabled !== false) add({ kind: "achievement", entryId: a.id }, a.description);
  }
  return lines;
}

/** Plain-text resume for the cover letter prompt. Contact details are left out. */
export function resumeToText(resume: Resume): string {
  const on = <T extends { enabled?: boolean }>(list?: T[]) => (list || []).filter((e) => e.enabled !== false);
  return [
    resume.profile.fullName,
    resume.profile.titles?.join(", "),
    resume.summary?.enabled !== false ? resume.summary?.text : "",
    "EXPERIENCE (jobs)",
    ...on(resume.experience).flatMap((e) => [`${e.role}, ${e.company} (${e.startDate} - ${e.currentlyWorking ? "Present" : e.endDate})`, ...e.bullets]),
    "PERSONAL PROJECTS (independent work, not done for any employer)",
    ...on(resume.projects).flatMap((p) => [`Project: ${p.title} (${p.technologies.join(", ")})`, ...p.bullets]),
    "RESEARCH",
    ...on(resume.research).flatMap((r) => [`Research: ${r.title}, ${r.institution}`, ...r.bullets]),
    "EDUCATION, SKILLS AND AWARDS",
    ...on(resume.education).map((e) => `${e.degree} ${e.field}, ${e.institution}`),
    ...(resume.skills || []).map((s) => `${s.title}: ${s.items.join(", ")}`),
    ...on(resume.achievements).map((a) => `${a.title}: ${a.description}`),
    ...on(resume.certifications).map((c) => `${c.title}, ${c.issuer}`),
  ]
    .filter((line) => line?.trim())
    .join("\n");
}

/** What the server needs to check nothing is credited to the wrong employer. */
export function letterFacts(resume: Resume) {
  const projects = (resume.projects || []).filter((p) => p.enabled !== false);
  return {
    jobs: (resume.experience || [])
      .filter((e) => e.enabled !== false)
      .map((e) => ({ employer: e.company, text: [e.role, ...e.bullets].join("\n") })),
    terms: [
      ...new Set([
        ...(resume.skills || []).flatMap((s) => s.items),
        ...projects.flatMap((p) => [p.title, ...p.technologies]),
      ]),
    ].slice(0, 300),
  };
}
