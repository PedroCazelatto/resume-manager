import type { Metadata } from "next";
import { AppName, SidebarContent } from "@/components/app-sidebar";
import { MobileMenu } from "@/components/mobile-menu";
import { SidebarProfile } from "@/app/sidebar-profile";
import { ResumeListProvider } from "@/components/resume-list-provider";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  // Each page names itself first in its tab, e.g. "Profile · Resume Manager" (decision 42).
  title: { default: "Resume Manager", template: "%s · Resume Manager" },
  description: "Tailored resumes from your own profile, written by a local model.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The inline script adds the `dark` class before React hydrates, so the DOM wins here.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {/* The sidebar's list of resumes and the main screen read the same list (F55). */}
        <ResumeListProvider>
          <div className="flex min-h-svh flex-col md:flex-row">
            {/* A sidebar of 20% of the width on wide screens, a top bar with a menu on narrow ones (F35, F55). */}
            <aside className="sticky top-0 hidden h-svh w-1/5 shrink-0 border-r bg-sidebar text-sidebar-foreground md:block">
              <SidebarContent profile={<SidebarProfile />} />
            </aside>
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-sidebar px-2 text-sidebar-foreground md:hidden">
              <AppName />
              <MobileMenu>
                <SidebarContent profile={<SidebarProfile />} />
              </MobileMenu>
            </header>
            <div className="min-w-0 flex-1">{children}</div>
          </div>
        </ResumeListProvider>
      </body>
    </html>
  );
}
