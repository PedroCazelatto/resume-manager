// A model review finding quotes the words of its claim that the profile doesn't support
// (Art. II.5, F67). A finding whose quote isn't in the claim it names is the model's own error.

/** Unicode NFKC, lower case, and every run of white space as one space, trimmed. */
function normalise(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
}

/** True when the quote appears in the claim's text, once both are normalised; an empty quote never does. */
export function quoteInClaim(quote: string, claim: string): boolean {
  const words = normalise(quote);
  return words.length > 0 && normalise(claim).includes(words);
}
