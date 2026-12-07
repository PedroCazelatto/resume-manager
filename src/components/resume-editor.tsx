"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { previewResume, saveResume } from "@/app/applications/[id]/actions";
import { ResumePreview } from "@/components/resume-preview";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useResumeList } from "@/components/resume-list-provider";
import { useResumePage } from "@/components/resume-page-context";
import type { ActiveRun } from "@/components/use-active-run";

const PREVIEW_DELAY_MS = 400;

interface Props {
  id: string;
  /** The content fields of resume.md, as YAML. */
  yaml: string;
  html: string;
  maxPages?: number;
  /** The run that is already working on this application or waiting for it, if any (F39). */
  active: ActiveRun | null;
}

/**
 * The PDF view of a resume's page (F71): print it, edit its content, and its live preview
 * (F20–F22). Verifying it again is the Verification card's button, which waits while this editor
 * has unsaved changes (F68).
 */
export function ResumeEditor({ id, yaml, html, maxPages, active }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [text, setText] = useState(yaml);
  const [savedText, setSavedText] = useState(yaml);
  const [edited, setEdited] = useState<{ text: string; html: string } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();
  // A run of this resume ("Verify again", "Fix and verify again") is in the queue, like a
  // generation (F42); while it waits or works, the editor stays busy, so a fix can't meet an edit.
  const { list } = useResumeList();
  const card = list?.find((c) => c.applicationId === id);
  // `active` covers the moment before the list has loaded in the browser.
  const verifying = card ? card.active : active !== null;
  const dirty = text !== savedText;
  const { view, setDirty } = useResumePage();

  useEffect(() => {
    setDirty(dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);
  // While editing, the preview shows the last edit that rendered; otherwise the saved file.
  const preview = dirty ? (edited?.html ?? html) : html;

  useEffect(() => {
    if (!dirty) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await previewResume(id, text);
      if (stale) return;
      if (result.ok) setEdited({ text, html: result.html });
      setProblems(result.ok ? [] : result.problems);
    }, PREVIEW_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [id, text, dirty]);

  function change(value: string) {
    setText(value);
    if (value === savedText) setProblems([]);
  }

  function save() {
    startSaving(async () => {
      const result = await saveResume(id, text);
      if (result.ok) setSavedText(text);
      setProblems(result.ok ? [] : result.problems);
    });
  }

  const busy = saving || verifying;

  return (
    <div className="space-y-3">
      {/* Print and Edit come first, so they stay in view above the preview (F35). Print is never
          disabled, whatever verification found: it prints what the preview shows (Art. VI.7, F66). */}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => frame.current?.contentWindow?.print()}>
          Print / Save as PDF
        </Button>
      </div>
      <details className="space-y-2 rounded-lg border px-3 py-2">
        <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">Edit the resume</summary>
        <Textarea
          aria-label="Resume content"
          className="mt-2 min-h-96 font-mono text-xs"
          spellCheck={false}
          value={text}
          disabled={busy}
          onChange={(e) => change(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={busy || !dirty || problems.length > 0} onClick={save}>
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button variant="outline" disabled={busy || !dirty} onClick={() => change(savedText)}>
            Discard changes
          </Button>
          <span className="text-sm text-muted-foreground">
            Saving checks names, dates and numbers again; the model review then has to run again.
          </span>
        </div>
      </details>
      {problems.length > 0 && (
        <ul className="list-disc pl-6 text-sm text-destructive">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      <ResumePreview html={preview} maxPages={maxPages} frameRef={frame} visible={view === "pdf"} />
    </div>
  );
}
