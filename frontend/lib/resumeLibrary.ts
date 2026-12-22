import type { Resume } from "@/types/resume";

// The resume being edited stays under ACTIVE_KEY (print, analyzer and import
// already use it). Every other saved resume sits in LIBRARY_KEY.
// shortcut: two builder tabs can overwrite each other's list; listen for the
// "storage" event if that starts to happen.
export const ACTIVE_KEY = "resumeforge-resume";
export const LIBRARY_KEY = "resumeforge-library";

export const resumeName = (r: Resume) => r.name?.trim() || r.profile?.fullName?.trim() || "Untitled resume";

export function copyOf(resume: Resume, name?: string): Resume {
  return { ...structuredClone(resume), id: crypto.randomUUID(), name };
}

export function readLibrary(): Resume[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LIBRARY_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// The list is written first everywhere below: if storage is full it throws
// before the active resume is touched, so nothing is lost.
const write = (library: Resume[], active: Resume) => {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
  localStorage.setItem(ACTIVE_KEY, JSON.stringify(active));
};

/** Make `next` the active resume and keep `current` in the list. */
export function openAsNew(current: Resume, next: Resume): Resume {
  write([...readLibrary(), current], next);
  return next;
}

/** Swap the active resume with library entry `index`. */
export function switchTo(current: Resume, index: number): Resume {
  const library = readLibrary();
  const next = library[index];
  if (!next) return current;
  library[index] = current;
  write(library, next);
  return next;
}

/** Drop the active resume; the last saved one (or `fallback`) takes its place. */
export function deleteActive(fallback: Resume): Resume {
  const library = readLibrary();
  const next = library.pop() ?? fallback;
  write(library, next);
  return next;
}

/** For imports: add `next` alongside whatever is already saved, never over it. */
export function saveImported(next: Resume): Resume {
  const named = { ...next, id: crypto.randomUUID() };
  const saved = localStorage.getItem(ACTIVE_KEY);
  if (saved) {
    try {
      return openAsNew(JSON.parse(saved) as Resume, named);
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e; // unreadable old save: replace it
    }
  }
  localStorage.setItem(ACTIVE_KEY, JSON.stringify(named));
  return named;
}
