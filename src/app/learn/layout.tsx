import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { loginDisabled } from "@/features/learn-ii-drive/server/config";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";

export default function LearningLayout({ children }: { children: ReactNode }) {
  return (
    <DriveShell wide links={<>
      <Button asChild variant="ghost" className="min-h-11"><DocumentLink href="/learn">My lessons</DocumentLink></Button>
      {!loginDisabled() && <SignOutButton />}
    </>}>
      {children}
    </DriveShell>
  );
}
