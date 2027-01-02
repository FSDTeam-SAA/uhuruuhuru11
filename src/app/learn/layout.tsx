import type { ReactNode } from "react";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { NavLinks } from "@/features/learn-ii-drive/ui/nav-links";
import { driveIdentity, isAdmin } from "@/features/learn-ii-drive/server/access";
import { loginDisabled } from "@/features/learn-ii-drive/server/config";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";

export default async function LearningLayout({ children }: { children: ReactNode }) {
  const student = await driveIdentity();
  return (
    <DriveShell wide links={<>
      <NavLinks admin={student !== null && isAdmin(student)} />
      {!loginDisabled() && <SignOutButton />}
    </>}>
      {children}
    </DriveShell>
  );
}
