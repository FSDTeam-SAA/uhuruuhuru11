import type { ReactNode } from "react";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { NavLinks } from "@/features/learn-ii-drive/ui/nav-links";
import { loginDisabled } from "@/features/learn-ii-drive/server/config";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";

export default function LearningLayout({ children }: { children: ReactNode }) {
  return (
    <DriveShell wide links={<>
      <NavLinks />
      {!loginDisabled() && <SignOutButton />}
    </>}>
      {children}
    </DriveShell>
  );
}
