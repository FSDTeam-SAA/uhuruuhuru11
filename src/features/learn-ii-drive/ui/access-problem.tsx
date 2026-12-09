import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { academyLinks } from "../server/learnworlds";
import { StatusScreen } from "./status-screen";

/** Explains why course access failed and what the student can do about it. */
export function AccessProblem({ access }: { access: "not-enrolled" | "unavailable" }) {
  const { checkout, course, school } = academyLinks();
  if (access === "not-enrolled") {
    return (
      <StatusScreen icon="lock" title="This lesson is part of your course" actions={<>
        {checkout && <Button asChild className="min-h-12"><a href={checkout}>Get course access <ArrowRight aria-hidden="true" /></a></Button>}
        {(course ?? school) && <Button asChild variant="outline" className="min-h-12"><a href={course ?? school}>Open the academy</a></Button>}
      </>}>
        <p>We couldn&apos;t find an active enrollment for your account.</p>
        <p>Open the lesson from your course, or sign in with the same email you use at II Learn Academy.</p>
      </StatusScreen>
    );
  }
  return (
    <StatusScreen icon="refresh" title="We couldn't verify your course access" actions={
      <Button asChild className="min-h-12"><a href="">Try again</a></Button>
    }>
      <p>The academy didn&apos;t respond in time. This is usually temporary — wait a moment and try again.</p>
      <p>If it keeps happening, contact II Learn Academy support.</p>
    </StatusScreen>
  );
}
