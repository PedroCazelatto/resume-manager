"use client";

import { useState } from "react";
import { addedMessage } from "@/domain/posting/known-links";
import { readLinks, refusedMessage, splitLines } from "@/domain/posting/links";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { enqueueRuns } from "@/components/use-run";

/**
 * The sidebar's "Add link" button and its dialog (F55): give postings' links, one per line, and
 * queue a run for each, as the home page's modal did (F26, F33). A link the profile already has
 * is skipped (F47). Once at least one link was added the dialog closes, and the skipped lines
 * are reported once under the button; when nothing was added it stays open and says why.
 */
export function AddLinkDialog() {
  const [open, setOpen] = useState(false);
  /** The links as typed, one per line. */
  const [links, setLinks] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The lines skipped by the last addition, shown under the button until the dialog opens again. */
  const [skipped, setSkipped] = useState<string[]>([]);

  function openChange(next: boolean) {
    setOpen(next);
    // Each opening starts empty, and the last report goes.
    setLinks("");
    setError(null);
    if (next) setSkipped([]);
  }

  async function add() {
    setError(null);
    const lines = splitLines(links);
    // Every line is checked before anything starts (F33). An Indeed link is queued like the
    // others: the server lists it as needing its text, without requesting it (F47).
    const read = readLinks(lines);
    if (!read.ok) {
      setError(refusedMessage(read.refused));
      return;
    }
    setSending(true);
    const reply = await enqueueRuns("/api/applications", { urls: lines });
    setSending(false);
    if ("error" in reply) {
      setError(reply.error);
      return;
    }
    if (reply.runIds.length === 0) {
      setError(addedMessage(0, reply.skipped));
      return;
    }
    setSkipped(reply.skipped.map(({ line, text, reason }) => `Line ${line} (${text}): ${reason}`));
    setOpen(false);
    setLinks("");
  }

  return (
    <div className="space-y-1.5">
      <Dialog open={open} onOpenChange={openChange}>
        <DialogTrigger render={<Button className="w-full" />}>
          <Icon name="plus" />
          Add link
        </DialogTrigger>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add link</DialogTitle>
            <DialogDescription>Each job posting&apos;s link becomes its own application.</DialogDescription>
          </DialogHeader>
          <Textarea
            aria-label="Links to the job postings, one per line"
            className="min-h-32"
            placeholder="https://… the job postings' pages, one link per line"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={links}
            disabled={sending}
            onChange={(e) => setLinks(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={sending || links.trim() === ""} onClick={add}>
              {sending ? "Adding…" : "Generate resume"}
            </Button>
          </div>
          {/* A refused list names one line per line of the message (F33). */}
          {error && (
            <p role="alert" className="text-sm whitespace-pre-line text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
      {skipped.length > 0 && (
        <p role="status" className="px-1 text-xs break-words whitespace-pre-line text-muted-foreground">
          {skipped.join("\n")}
        </p>
      )}
    </div>
  );
}
