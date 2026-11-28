"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** "View profile", under the profile picker; it looks selected while its page is open, as the open resume's card does (F58). */
export function ViewProfileLink() {
  const current = usePathname() === "/profile";
  return (
    <Link
      href="/profile"
      aria-current={current ? "page" : undefined}
      className={cn(
        "block text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline",
        current && "font-medium text-sidebar-primary hover:text-sidebar-primary",
      )}
    >
      View profile
    </Link>
  );
}
