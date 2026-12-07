"use client";

import { useState } from "react";
import type { ResumeCard } from "@/domain/job-application/resume-list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { enqueueRuns } from "@/components/use-run";

/**
 * Takes the posting's text for a resume whose fetch failed, Indeed included (F48): it goes to
 * the resume's own run, which moves on with it, or to its application when no run of it is in
 * memory (F26). The link is kept with the text, as every posting keeps its link (F47).
 */
export function PasteDialog({ card, onClose }: { card: ResumeCard | null; onClose: (sent: boolean) => void }) {
  const [posting, setPosting] = useState("");
  const [link, setLink] = useState(card?.url ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!card) return;
    setSending(true);
    setError(null);
    const target = card.pasteTo === "run" ? `/api/runs/${card.runId}/posting` : `/api/applications/${card.applicationId}/posting`;
    const reply = await enqueueRuns(target, { posting, url: link });
    setSending(false);
    if ("error" in reply) setError(reply.error);
    else onClose(true);
  }

  return (
    <Dialog open={card !== null} onOpenChange={(open) => !open && onClose(false)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Paste the posting&apos;s text</DialogTitle>
          <DialogDescription>Paste the posting&apos;s text here. Its link is kept with the application.</DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Job posting"
          placeholder="Paste the full job posting here"
          className="max-h-[50svh] min-h-60"
          value={posting}
          disabled={sending}
          onChange={(e) => setPosting(e.target.value)}
        />
        <label className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <span className="text-muted-foreground">Link</span>
          <Input
            type="url"
            required
            placeholder="The posting's page, saved with the application"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={link}
            disabled={sending}
            onChange={(e) => setLink(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm whitespace-pre-line text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button disabled={sending || posting.trim() === "" || link.trim() === ""} onClick={send}>
            Generate resume
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
