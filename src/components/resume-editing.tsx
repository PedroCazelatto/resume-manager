"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface ResumeEditing {
  /** The resume editor holds changes that aren't saved. */
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
}

const ResumeEditingContext = createContext<ResumeEditing>({ dirty: false, setDirty: () => {} });

/**
 * Shares, on a resume's page, whether the editor has unsaved changes, so the Verification card's
 * button waits for them to be saved or discarded: a fix must not overwrite an edit (F68).
 */
export function ResumeEditingProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  return <ResumeEditingContext.Provider value={{ dirty, setDirty }}>{children}</ResumeEditingContext.Provider>;
}

export const useResumeEditing = () => useContext(ResumeEditingContext);
