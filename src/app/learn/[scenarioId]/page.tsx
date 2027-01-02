import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { firstName, learningAccess } from "@/features/learn-ii-drive/server/access";
import { coachEnabled, realtimeEnabled, voiceEnabled } from "@/features/learn-ii-drive/server/config";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";
import { openLessonWithCoach } from "@/features/learn-ii-drive/server/orchestrator";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";
import { getScenario } from "@/features/learn-ii-drive/scenarios";
import { AccessProblem } from "@/features/learn-ii-drive/ui/access-problem";
import { LessonExperience } from "@/features/learn-ii-drive/ui/lesson-experience";
import { StatusScreen } from "@/features/learn-ii-drive/ui/status-screen";

export const metadata = { title: "Lesson | LEARN II DRIVE" };

/**
 * Launch → access validation → session initialization (or recovery) → scenario configuration.
 * Refreshing this page resumes the saved session at its last confirmed step.
 */
export default async function LessonPage({ params }: { params: Promise<{ scenarioId: string }> }) {
  const { scenarioId } = await params;
  const scenario = getScenario(scenarioId);
  if (!scenario) notFound();
  const { student, access } = await learningAccess();
  if (!student) redirect(`/login?callbackUrl=${encodeURIComponent(`/learn/${scenario.id}`)}`);
  if (access !== "review" && access !== "enrolled") return <AccessProblem access={access} />;
  if (!driveStoreConfigured()) {
    return <StatusScreen title="Lessons are temporarily unavailable"><p>Lesson storage isn&apos;t configured on this server. Please contact the academy.</p></StatusScreen>;
  }

  let initial;
  let coach;
  let autoVoice;
  try {
    ({ snapshot: initial, coach, autoVoice } = await openLessonWithCoach(student, scenario.id));
  } catch {
    return (
      <StatusScreen icon="refresh" title="We couldn't load your lesson" actions={<Button asChild className="min-h-12"><a href={`/learn/${scenario.id}`}>Try again</a></Button>}>
        <p>Something went wrong while preparing the lesson. Your previous progress is safe.</p>
      </StatusScreen>
    );
  }

  const { course } = academyLinks();
  return (
    <LessonExperience
      scenario={scenario}
      coach={coach}
      firstName={firstName(student)}
      initial={initial}
      autoVoice={autoVoice}
      coachEnabled={coachEnabled()}
      voiceEnabled={voiceEnabled()}
      realtimeEnabled={realtimeEnabled()}
      courseUrl={course ?? null}
      relaunchUrl={student.launch && course ? course : `/login?callbackUrl=${encodeURIComponent(`/learn/${scenario.id}`)}`}
    />
  );
}
