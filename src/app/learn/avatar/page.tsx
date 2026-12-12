import { redirect } from "next/navigation";
import { getScenario, listScenarios } from "@/features/learn-ii-drive/scenarios";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { coachView } from "@/features/learn-ii-drive/server/avatar-coach";
import { avatarCreationEnabled, liveEnabled } from "@/features/learn-ii-drive/server/liveavatar";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";
import { AccessProblem } from "@/features/learn-ii-drive/ui/access-problem";
import { AvatarCoach } from "@/features/learn-ii-drive/ui/avatar-coach";
import { StatusScreen } from "@/features/learn-ii-drive/ui/status-screen";

export const metadata = { title: "Live Coach | LEARN II DRIVE" };

export default async function AvatarPage({ searchParams }: { searchParams: Promise<{ lesson?: string }> }) {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login?callbackUrl=%2Flearn%2Favatar");
  if (access !== "review" && access !== "enrolled") return <AccessProblem access={access} />;
  if (!driveStoreConfigured()) {
    return <StatusScreen title="The live coach is temporarily unavailable"><p>Lesson storage isn&apos;t configured on this server.</p></StatusScreen>;
  }
  const { lesson } = await searchParams;
  const scenario = (lesson && getScenario(lesson)) || listScenarios()[0];
  return (
    <div className="mx-auto grid max-w-xl gap-5">
      <header className="grid gap-2">
        <h1 className="text-3xl font-extrabold">Your live coach</h1>
        <p className="text-muted-foreground">{scenario.briefing.happening} {scenario.briefing.trigger}</p>
      </header>
      <section aria-labelledby="decision" className="panel grid gap-2 p-5">
        <h2 id="decision" className="text-lg font-bold">{scenario.checkpoint.prompt}</h2>
        <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
          {scenario.choices.map((choice) => <li key={choice.id}>{choice.label}</li>)}
        </ul>
        <p className="text-sm">Answer out loud, then ask your coach anything about it.</p>
      </section>
      <AvatarCoach initial={await coachView(student.owner)} scenarioId={scenario.id}
        canCreate={avatarCreationEnabled()} canTalk={liveEnabled(scenario.id)} />
    </div>
  );
}
