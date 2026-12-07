"use client";

import { useId, type RefObject } from "react";
import { flushSync } from "react-dom";
import type { PostingFieldProblems } from "@/domain/posting/start";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  posting: string;
  link: string;
  /** Each field's problem, shown under it once a send was refused. */
  problems: PostingFieldProblems;
  disabled: boolean;
  onPostingChange: (value: string) => void;
  onLinkChange: (value: string) => void;
  postingRef: RefObject<HTMLTextAreaElement | null>;
  linkRef: RefObject<HTMLInputElement | null>;
  postingClassName?: string;
}

/**
 * The posting's text and its link, inside a form that sends them (F47, decision 43). A field
 * with a problem is marked invalid and described by it; the parent clears the problem as soon
 * as the field changes. Link fields are identifiers, so autocorrect, capitals and spellcheck
 * are off there.
 */
export function PostingFields({
  posting,
  link,
  problems,
  disabled,
  onPostingChange,
  onLinkChange,
  postingRef,
  linkRef,
  postingClassName,
}: Props) {
  const id = useId();
  const postingError = `${id}-posting-error`;
  const linkId = `${id}-link`;
  const linkError = `${id}-link-error`;
  return (
    <>
      <div className="space-y-1.5">
        <Textarea
          ref={postingRef}
          name="posting"
          aria-label="Job posting"
          placeholder="Paste the full job posting here"
          required
          aria-invalid={problems.posting !== undefined}
          aria-describedby={problems.posting !== undefined ? postingError : undefined}
          className={postingClassName}
          value={posting}
          disabled={disabled}
          onChange={(e) => onPostingChange(e.target.value)}
        />
        {problems.posting !== undefined && (
          <p id={postingError} className="text-sm text-destructive">
            {problems.posting}
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <div className="flex flex-col gap-1.5 text-sm sm:flex-row sm:items-center sm:gap-3">
          <label htmlFor={linkId} className="text-muted-foreground">
            Link
          </label>
          <Input
            id={linkId}
            ref={linkRef}
            name="url"
            type="url"
            required
            placeholder="The posting's page, saved with the application"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={problems.link !== undefined}
            aria-describedby={problems.link !== undefined ? linkError : undefined}
            value={link}
            disabled={disabled}
            onChange={(e) => onLinkChange(e.target.value)}
          />
        </div>
        {problems.link !== undefined && (
          <p id={linkError} className="text-sm text-destructive">
            {problems.link}
          </p>
        )}
      </div>
    </>
  );
}

/**
 * Checks the fields before a send and shows their problems. When one has a problem, focus moves
 * to the first such field, after it is marked invalid, so a screen reader reads its problem;
 * answers whether the fields can be sent.
 */
export function checkPostingFields(
  found: PostingFieldProblems,
  show: (problems: PostingFieldProblems) => void,
  postingRef: RefObject<HTMLTextAreaElement | null>,
  linkRef: RefObject<HTMLInputElement | null>,
): boolean {
  // Rendered at once, so the field is described by its problem before it takes focus.
  flushSync(() => show(found));
  if (found.posting !== undefined) postingRef.current?.focus();
  else if (found.link !== undefined) linkRef.current?.focus();
  return found.posting === undefined && found.link === undefined;
}
