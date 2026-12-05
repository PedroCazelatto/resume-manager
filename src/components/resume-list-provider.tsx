"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Home, SkillRunSummary } from "@/app/home";
import type { ResumeCard } from "@/domain/job-application/resume-list";
import { tellEndedRuns } from "@/components/run-notifications";
import { RUNS_CHANGED } from "@/components/use-run";

const REFRESH_MS = 2000;

/** Tells the list that the selected profile changed, so it empties at once (Art. III.7). */
export const PROFILE_CHANGED = "profile-changed";

interface ResumeListState {
  /** The selected profile's resumes, newest first; null until the first answer. */
  list: ResumeCard[] | null;
  /** The runs writing approved skills into the profile, which the home page shows (F63). */
  skills: SkillRunSummary[];
  /** Reads the list again now, after an action of this tab. */
  refresh: () => Promise<void>;
}

const ResumeListContext = createContext<ResumeListState>({ list: null, skills: [], refresh: async () => {} });

/**
 * Keeps the selected profile's list of resumes for the sidebar and the main screen (F55). It
 * reads `GET /api/runs` every 2 seconds on every page, and at once when this tab queues or
 * cancels something; every refresh tells about the runs that ended (F38).
 */
export function ResumeListProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<ResumeCard[] | null>(null);
  const [skills, setSkills] = useState<SkillRunSummary[]>([]);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/runs").catch(() => null);
    if (!response?.ok) {
      // No profile chosen yet, or the app is unreachable: nothing to list.
      if (response?.status === 400) {
        setList([]);
        setSkills([]);
      }
      return;
    }
    const next = (await response.json()) as Home;
    setList(next.list);
    setSkills(next.skills);
    // A run that ended since this tab saw it waiting or running is told about (F38).
    tellEndedRuns(next.runs);
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, REFRESH_MS);
    const changedProfile = () => {
      setList(null);
      setSkills([]);
      void refresh();
    };
    window.addEventListener(RUNS_CHANGED, refresh);
    window.addEventListener(PROFILE_CHANGED, changedProfile);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener(RUNS_CHANGED, refresh);
      window.removeEventListener(PROFILE_CHANGED, changedProfile);
    };
  }, [refresh]);

  return <ResumeListContext.Provider value={{ list, skills, refresh }}>{children}</ResumeListContext.Provider>;
}

/** The selected profile's list of resumes and a way to read it again. */
export function useResumeList(): ResumeListState {
  return useContext(ResumeListContext);
}
