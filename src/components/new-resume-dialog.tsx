"use client";

import { useRef, useState, type FormEvent } from "react";
import { postingFieldProblems, type PostingFieldProblems } from "@/domain/posting/start";
import { Icon } from "@/components/icon";
import { checkPostingFields, PostingFields } from "@/components/posting-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { enqueueRun } from "@/components/use-run";

/**
 * The sidebar's "New resume" button and its dialog (F61): a posting's text and its link, both
 * required (F47), queued as a new resume. The server keeps one application per link
 * (decision 14) and says why when it adds nothing. It is a form: Enter in the link sends it,
 * and "Generate resume" stays enabled, naming each field's problem when it can't send
 * (decision 43). The dialog stays open after "Generate resume": it empties its fields once the
 * resume is queued, and keeps them when it is refused. Each opening starts empty.
 */
export function NewResumeDialog() {
  const [open, setOpen] = useState(false);
  const [posting, setPosting] = useState("");
  const [link, setLink] = useState("");
  const [problems, setProblems] = useState<PostingFieldProblems>({});
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const postingRef = useRef<HTMLTextAreaElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);

  function openChange(next: boolean) {
    setOpen(next);
    setPosting("");
    setLink("");
    setProblems({});
    setMessage(null);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (!checkPostingFields(postingFieldProblems(posting, link), setProblems, postingRef, linkRef)) return;
    setSending(true);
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
        <form noValidate onSubmit={send} className="grid gap-4">
          <PostingFields
            posting={posting}
            link={link}
            problems={problems}
            disabled={sending}
            postingRef={postingRef}
            linkRef={linkRef}
            postingClassName="max-h-[50svh] min-h-48"
            onPostingChange={(value) => {
              setPosting(value);
              setProblems((found) => ({ ...found, posting: undefined }));
              setMessage(null);
            }}
            onLinkChange={(value) => {
              setLink(value);
              setProblems((found) => ({ ...found, link: undefined }));
              setMessage(null);
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={sending}>
              Generate resume
            </Button>
            {message && (
              <p role="status" className={message.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
                {message.text}
              </p>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
