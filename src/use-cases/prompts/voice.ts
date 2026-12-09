// Writing rules every resume follows, stated in these same words by the tailoring prompt and the
// fix step (F68): the voice (backlog F65) and where the summary comes from (F76).

export const VOICE_RULE = `Write in the implied first person, as resumes are written: the summary, every bullet, and every extra have no subject pronoun, and never use the candidate's name, "he", "she", "him", "his", "her", or "I". For example: "Versatile engineer with…", "Led the migration…".`;

export const SUMMARY_RULE = `Write the resume's summary from the whole profile (experience, education, projects, skills). summary.md holds only the candidate's goals and target roles: use it to understand what they are looking for, not as the text of the summary.`;
