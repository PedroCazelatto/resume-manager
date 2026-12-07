"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { enqueueRun } from "@/components/use-run";

/**
 * The sidebar's "New resume" button and its dialog (F61): a posting's text and its link, both
 * required (F47), queued as a new resume. The server keeps one application per link
 * (decision 14) and says why when it adds nothing. The dialog stays open after "Generate resume":
 * it empties its fields once the resume is queued, and keeps them when it is refused. Each
 * opening starts empty.
 */
export function NewResumeDialog() {
  const [open, setOpen] = useState(false);
  const [posting, setPosting] = useState("");
  const [link, setLink] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  function openChange(next: boolean) {
    setOpen(next);
    setPosting("");
    setLink("");
    setMessage(null);
  }

  async function send() {
    setSending(true);
    setMessage(null);
    const reply = await enqueueRun("/api/applications", { posting, url: link });
    setSending(false);
    if ("error" in reply) {
      setMessage({ error: true, text: reply.error });
      return;
    }
    setPosting("");
    setLink("");
    setMessage({ error: false, text: "Added to the list of resumes." });
  }

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger render={<Button className="w-full" />}>
        <Icon name="plus" />
        New resume
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New resume</DialogTitle>
          <DialogDescription>Paste the job posting&apos;s text, with its link.</DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Job posting"
          placeholder="Paste the full job posting here"
          className="max-h-[50svh] min-h-48"
          value={posting}
          disabled={sending}
          onChange={(e) => {
            setPosting(e.target.value);
            setMessage(null);
          }}
        />
        <label className="flex flex-col gap-1.5 text-sm sm:flex-row sm:items-center sm:gap-3">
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
            onChange={(e) => {
              setLink(e.target.value);
              setMessage(null);
            }}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={sending || posting.trim() === "" || link.trim() === ""} onClick={send}>
            Generate resume
          </Button>
          {message && (
            <p role="status" className={message.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
              {message.text}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
