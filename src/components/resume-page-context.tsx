"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** What a resume's page shows under its status card: the steps' outputs, or the PDF (F71). */
export type ResumeView = "details" | "pdf";

interface ResumePage {
  view: ResumeView;
  setView: (view: ResumeView) => void;
  /** The resume editor holds changes that aren't saved (F68). */
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
}

const ResumePageContext = createContext<ResumePage>({ view: "details", setView: () => {}, dirty: false, setDirty: () => {} });

/**
 * What the parts of a resume's page share in the browser: which view shows, switched by the status
 * card's "View PDF" (F71), and whether the editor has unsaved changes, so the Verification card's
 * button waits for them to be saved or discarded (F68). The view isn't in the URL: a reload shows
 * the details.
 */
export function ResumePageProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<ResumeView>("details");
  const [dirty, setDirty] = useState(false);
  return <ResumePageContext.Provider value={{ view, setView, dirty, setDirty }}>{children}</ResumePageContext.Provider>;
}

export const useResumePage = () => useContext(ResumePageContext);

/**
 * One of the page's two views. The other stays mounted but hidden, so unsaved edits survive
 * switching (F71); focus moves to the view that appears.
 */
export function ResumePageView({ view, children }: { view: ResumeView; children: ReactNode }) {
  const { view: shown } = useResumePage();
  const active = shown === view;
  const element = useRef<HTMLDivElement>(null);
  const previous = useRef(shown);

  useEffect(() => {
    if (previous.current !== shown && active) element.current?.focus({ preventScroll: true });
    previous.current = shown;
  }, [shown, active]);

  return (
    <div
      ref={element}
      tabIndex={-1}
      inert={!active}
      aria-hidden={active ? undefined : true}
      className={cn("space-y-6 outline-none", !active && "inactive-view")}
    >
      {children}
    </div>
  );
}
