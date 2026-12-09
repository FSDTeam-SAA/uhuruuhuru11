import { DriveShell } from "@/features/learn-ii-drive/drive-shell";
import { launchEnabled } from "@/features/learn-ii-drive/server/launch";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";
import { LaunchHandoff } from "@/features/learn-ii-drive/ui/launch-handoff";

export const metadata = { title: "Opening your lesson | LEARN II DRIVE", referrer: "no-referrer" };

/**
 * Entry point for course launches: /launch#token=<signed launch token>&lesson=road-rage
 * The token travels in the URL fragment so it is never sent to servers or written to access logs.
 */
export default function LaunchPage() {
  const { course } = academyLinks();
  return (
    <DriveShell>
      <LaunchHandoff enabled={launchEnabled()} courseUrl={course ?? null} />
    </DriveShell>
  );
}
