"use client";

import { useState } from "react";
import { SectionCard } from "@/components/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { enqueueRun } from "@/components/use-run";

/**
 * The home page's box for a posting whose link can't be fetched (F55): its text and its link,
 * both required, as the old "Paste text" tab had them (F09, F47). The server keeps one
 * application per link (decision 14), and says why when it adds nothing. After sending, the box
 * empties and the main screen stays here; the new card appears in the sidebar's list.
 */
export function PastePostingBox() {
  const [posting, setPosting] = useState("");
  const [link, setLink] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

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
    <SectionCard
      title="Paste a posting"
      description="For a posting whose link can't be fetched: paste its text, with its link."
      contentClassName="space-y-3"
    >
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
    </SectionCard>
  );
}
