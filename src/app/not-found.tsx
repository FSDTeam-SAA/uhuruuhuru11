import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { StatusScreen } from "@/features/learn-ii-drive/ui/status-screen";

export default function NotFound() {
  return (
    <DriveShell>
      <StatusScreen title="Wrong turn" actions={<Button asChild className="min-h-12"><DocumentLink href="/learn">Go to my lessons <ArrowRight aria-hidden="true" /></DocumentLink></Button>}>
        <p>We couldn&apos;t find that page. It may have moved, or the link may be incomplete.</p>
      </StatusScreen>
    </DriveShell>
  );
}
