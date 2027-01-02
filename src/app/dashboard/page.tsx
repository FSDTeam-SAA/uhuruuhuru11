import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";
import { ResultsList } from "@/features/learn-ii-drive/results-list";
import { listScenarios } from "@/features/learn-ii-drive/scenarios";
import { driveIdentity, isAdmin } from "@/features/learn-ii-drive/server/access";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";
import { driverResults, type DriverResult } from "@/features/learn-ii-drive/server/progress";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";
import { NavLinks } from "@/features/learn-ii-drive/ui/nav-links";
import { StatusScreen } from "@/features/learn-ii-drive/ui/status-screen";

export const metadata = { title: "Results | LEARN II DRIVE" };

function totals(drivers: DriverResult[]) {
  const decided = drivers.filter((driver) => driver.first);
  return [
    { label: "Drivers", value: String(drivers.length) },
    { label: "Started the lesson", value: `${drivers.filter((driver) => driver.status !== "not-started").length} of ${drivers.length}` },
    { label: "Completed it", value: `${drivers.filter((driver) => driver.status === "completed").length} of ${drivers.length}` },
    { label: "Made the safer choice first time", value: decided.length ? `${decided.filter((driver) => driver.first?.outcome === "safer").length} of ${decided.length}` : "No choices yet" },
  ];
}

/** The academy's view of every driver's lesson result. Student management itself stays in LearnWorlds. */
export default async function ResultsPage() {
  const student = await driveIdentity();
  if (!student) redirect("/login?callbackUrl=%2Fdashboard");
  if (!isAdmin(student)) redirect("/learn");
  const drivers = driveStoreConfigured() ? await driverResults(student.owner).catch((error: unknown) => {
    console.error("Results could not load", { name: error instanceof Error ? error.name : "unknown" });
    return null;
  }) : null;
  const { school } = academyLinks();
  return (
    <DriveShell wide links={<><NavLinks admin /><SignOutButton /></>}>
      {drivers ? (
        <div className="grid gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold">Results</h1>
              <p className="mt-1 text-muted-foreground">{listScenarios().map((scenario) => scenario.title).join(", ")} lesson. Each row shows a driver&apos;s first results; open one to see every attempt.</p>
            </div>
            {school && <Button asChild variant="outline" className="min-h-11"><a href={school}>Manage students in LearnWorlds</a></Button>}
          </div>
          {drivers.length ? (
            <>
              <dl className="panel grid grid-cols-2 gap-x-6 gap-y-5 p-5 lg:grid-cols-4">
                {totals(drivers).map(({ label, value }) => (
                  <div key={label} className="flex flex-col justify-between gap-1">
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="text-xl font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <ResultsList drivers={drivers} />
            </>
          ) : (
            <div className="panel grid gap-2 p-6">
              <h2 className="text-xl font-bold">No drivers yet</h2>
              <p className="max-w-prose text-muted-foreground">Drivers appear here as soon as their logins are added, even before they start the lesson.</p>
            </div>
          )}
          <p className="max-w-prose text-sm text-muted-foreground">
            The quiz at the end of the course is recorded in LearnWorlds, not here. Conversations with the coach, written plans and coach photos are private to each driver.
          </p>
        </div>
      ) : (
        <StatusScreen icon="refresh" title="The results couldn't load" actions={<Button asChild className="min-h-12"><a href="/dashboard">Try again</a></Button>}>
          <p>Nothing is lost. Please try again in a moment.</p>
        </StatusScreen>
      )}
    </DriveShell>
  );
}
