"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Home, SkillRunSummary } from "@/app/home";
import type { ResumeCard } from "@/domain/job-application/resume-list";
import { reconnect, subscribeHome } from "@/components/live";
import { tellEndedRuns } from "@/components/run-notifications";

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
 * Keeps the selected profile's list of resumes for the sidebar and the main screen (F55). The
 * server pushes it over the tab's WebSocket each time it changes, so nothing polls (F53); an
 * action of this tab may also read it once with `refresh`. Every list tells about the runs that
 * ended (F38).
 */
export function ResumeListProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<ResumeCard[] | null>(null);
  const [skills, setSkills] = useState<SkillRunSummary[]>([]);

  /** Shows a list read for the selected profile, and tells about the runs that ended since the last one (F38). */
  const show = useCallback((home: Home | "no-profile") => {
    // No profile chosen yet: nothing to list.
    if (home === "no-profile") {
      setList([]);
      setSkills([]);
      return;
    }
    setList(home.list);
    setSkills(home.skills);
    tellEndedRuns(home.runs);
  }, []);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/runs").catch(() => null);
    if (!response?.ok) {
      // No profile chosen yet, or the app is unreachable: nothing to list.
      if (response?.status === 400) show("no-profile");
      return;
    }
    show((await response.json()) as Home);
  }, [show]);

  useEffect(() => {
    const stop = subscribeHome(show);
    const changedProfile = () => {
      setList(null);
      setSkills([]);
      reconnect();
    };
    window.addEventListener(PROFILE_CHANGED, changedProfile);
    return () => {
      stop();
      window.removeEventListener(PROFILE_CHANGED, changedProfile);
    };
  }, [show]);

  return <ResumeListContext.Provider value={{ list, skills, refresh }}>{children}</ResumeListContext.Provider>;
}

/** The selected profile's list of resumes and a way to read it again. */
export function useResumeList(): ResumeListState {
  return useContext(ResumeListContext);
}
