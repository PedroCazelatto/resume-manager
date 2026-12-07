"use client";

import { useRef, useState, type FormEvent } from "react";
import type { ResumeCard } from "@/domain/job-application/resume-list";
import { postingFieldProblems, type PostingFieldProblems } from "@/domain/posting/start";
import { checkPostingFields, PostingFields } from "@/components/posting-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { enqueueRuns } from "@/components/use-run";

/**
 * Takes the posting's text for a resume whose fetch failed, Indeed included (F48): it goes to
 * the resume's own run, which moves on with it, or to its application when no run of it is in
 * memory (F26). The link is kept with the text, as every posting keeps its link (F47). It is a
 * form: Enter in the link sends it, and "Generate resume" stays enabled, naming each field's
 * problem when it can't send (decision 43).
 */
export function PasteDialog({ card, onClose }: { card: ResumeCard | null; onClose: (sent: boolean) => void }) {
  const [posting, setPosting] = useState("");
  const [link, setLink] = useState(card?.url ?? "");
  const [problems, setProblems] = useState<PostingFieldProblems>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const postingRef = useRef<HTMLTextAreaElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!card) return;
    setError(null);
    if (!checkPostingFields(postingFieldProblems(posting, link), setProblems, postingRef, linkRef)) return;
    setSending(true);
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
        <form noValidate onSubmit={send} className="grid gap-4">
          <PostingFields
            posting={posting}
            link={link}
            problems={problems}
            disabled={sending}
            postingRef={postingRef}
            linkRef={linkRef}
            postingClassName="max-h-[50svh] min-h-60"
            onPostingChange={(value) => {
              setPosting(value);
              setProblems((found) => ({ ...found, posting: undefined }));
            }}
            onLinkChange={(value) => {
              setLink(value);
              setProblems((found) => ({ ...found, link: undefined }));
            }}
          />
          {error && (
            <p role="alert" className="text-sm whitespace-pre-line text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={sending}>
              Generate resume
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
