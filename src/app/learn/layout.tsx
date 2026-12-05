import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";

export default function LearningLayout({ children }: { children: ReactNode }) {
  return (
    <DriveShell links={
      <>
        <Button asChild variant="ghost" className="min-h-11"><DocumentLink href="/learn">Learning</DocumentLink></Button>
        <Button asChild variant="ghost" className="min-h-11"><DocumentLink href="/learn/coach">My coach</DocumentLink></Button>
        <SignOutButton />
      </>
    }>
      {children}
    </DriveShell>
  );
}
