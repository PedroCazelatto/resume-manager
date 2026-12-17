import type { Home } from "@/use-cases/job-application/resume-list";
import type { RunRegistry } from "@/use-cases/runs/registry";

// Pushes a profile's list of resumes to whoever watches it, every time it changes (F53): when
// the runs in memory change in a way the list shows, and when the app has written the profile's
// files. The list is read again only then, and sent only when it differs from the last one sent,
// so a run's token progress sends nothing.

export interface WatchHomeDeps {
  readHome: (slug: string) => Promise<Home>;
  registry: () => RunRegistry;
  /** Calls the listener with a profile's slug each time the app wrote that profile's files; returns how to stop. */
  onFilesChanged: (listener: (slug: string) => void) => () => void;
}

/** Starts watching a profile's list: `send` gets it at once, then each time it changes. Returns how to stop. */
export type WatchHome = (slug: string, send: (home: Home) => void) => () => void;

export function createWatchHome({ readHome, registry, onFilesChanged }: WatchHomeDeps): WatchHome {
  return (slug, send) => {
    let stopped = false;
    let lastSent: string | null = null;
    let reading = false;
    let readAgain = false;
    let checkPending = false;

    /** What the list shows of the runs in memory: changes there are the only ones that need a new read. */
    const runsKey = () => JSON.stringify([registry().list(slug), registry().skillRuns(slug)]);
    let lastRuns = runsKey();

    async function update() {
      if (stopped) return;
      if (reading) {
        readAgain = true;
        return;
      }
      reading = true;
      try {
        const home = await readHome(slug);
        const text = JSON.stringify(home);
        if (!stopped && text !== lastSent) {
          lastSent = text;
          send(home);
        }
      } catch (error) {
        // File paths at most, never a profile's content (Art. III.4).
        console.error(error);
      } finally {
        reading = false;
        if (readAgain) {
          readAgain = false;
          void update();
        }
      }
    }

    // A burst of changes (a run ending, then the next one starting) is checked once.
    function runsChanged() {
      if (checkPending || stopped) return;
      checkPending = true;
      queueMicrotask(() => {
        checkPending = false;
        if (stopped) return;
        const key = runsKey();
        if (key === lastRuns) return;
        lastRuns = key;
        void update();
      });
    }

    const stopRuns = registry().watch(runsChanged);
    const stopFiles = onFilesChanged((changed) => {
      if (changed === slug) void update();
    });
    void update();

    return () => {
      stopped = true;
      stopRuns();
      stopFiles();
    };
  };
}
