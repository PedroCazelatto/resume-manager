import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ResumeList } from "@/components/resume-list";
import { ThemeToggle } from "@/components/theme-toggle";

/** The app's name; it links home. */
export function AppName() {
  return (
    <Link href="/" className="px-2 text-base font-semibold tracking-tight">
      Resume Manager
    </Link>
  );
}

/**
 * The sidebar of every page (F55): from top to bottom, the app's name, the selected profile and
 * the "Add link" button (`profile`, read by the app from the profiles), the list of resumes,
 * which scrolls on its own, and the dark-mode toggle. On narrow screens it opens from the top
 * bar's menu (F35).
 */
export function SidebarContent({ profile }: { profile: ReactNode }) {
  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <AppName />
      <Suspense fallback={null}>{profile}</Suspense>
      {/* The list of resumes is the app's navigation; inside <nav>, Safari keeps its list semantics too. */}
      <nav aria-label="Resumes" className="min-h-0 flex-1 overflow-y-auto">
        {/* The list reads the URL to highlight the resume shown, so it renders inside <Suspense>. */}
        <Suspense fallback={null}>
          <ResumeList />
        </Suspense>
      </nav>
      <div>
        <ThemeToggle />
      </div>
    </div>
  );
}
