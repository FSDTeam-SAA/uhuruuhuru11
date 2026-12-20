import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { listScenarios } from "@/features/learn-ii-drive/scenarios";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { coachEnabled, realtimeEnabled, voiceEnabled } from "@/features/learn-ii-drive/server/config";
import { openCoachSession } from "@/features/learn-ii-drive/server/orchestrator";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";
import { coachFor } from "@/features/learn-ii-drive/server/voice-coach";
import { AccessProblem } from "@/features/learn-ii-drive/ui/access-problem";
import { CoachPage } from "@/features/learn-ii-drive/ui/coach-page";
import { StatusScreen } from "@/features/learn-ii-drive/ui/status-screen";

export const metadata = { title: "AI Coach | LEARN II DRIVE" };

/** Dedicated full-page chat with the AI coach (voice, text or photo). */
export default async function CoachRoute() {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login?callbackUrl=%2Flearn%2Fcoach");
  if (access !== "review" && access !== "enrolled") return <AccessProblem access={access} />;
  if (!driveStoreConfigured()) {
    return <StatusScreen title="The coach is temporarily unavailable"><p>Lesson storage isn&apos;t configured on this server. Please contact the academy.</p></StatusScreen>;
  }
  // One lesson today; the coach follows whichever lesson the student started last once more are added.
  const scenario = listScenarios()[0];
  let initial;
  let coach;
  try {
    [initial, coach] = await Promise.all([openCoachSession(student, scenario.id), coachFor(student.owner)]);
  } catch {
    return (
      <StatusScreen icon="refresh" title="We couldn't open your coach" actions={<Button asChild className="min-h-12"><DocumentLink href="/learn/coach">Try again</DocumentLink></Button>}>
        <p>Something went wrong. Your earlier conversation is safe.</p>
      </StatusScreen>
    );
  }
  return (
    <CoachPage coach={coach} initial={initial} lesson={{ id: scenario.id, title: scenario.title }}
      coachEnabled={coachEnabled()} voiceEnabled={voiceEnabled()} realtimeEnabled={realtimeEnabled()} />
  );
}
