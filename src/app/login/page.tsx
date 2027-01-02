import { redirect } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { LoginForm } from "@/features/auth/login-form";
import { reviewAccessConfigured } from "@/features/auth/review";
import { DriveShell, Logo } from "@/features/learn-ii-drive/drive-shell";
import { loginDisabled } from "@/features/learn-ii-drive/server/config";
import { driveIdentity, isAdmin } from "@/features/learn-ii-drive/server/access";
import { launchEnabled } from "@/features/learn-ii-drive/server/launch";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";

export const metadata = { title: "Sign in | LEARN II DRIVE" };

/** Only same-site lesson pages (and the admin dashboard) are accepted as post-login destinations. */
function safeDestination(value: string | string[] | undefined) {
  return typeof value === "string" && /^\/(?:dashboard|learn(?:\/[a-z0-9-]{1,40})?)$/.test(value) ? value : null;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[]; expired?: string }> }) {
  const query = await searchParams;
  if (loginDisabled()) redirect("/learn");
  const callbackUrl = safeDestination(query.callbackUrl);
  const student = await driveIdentity();
  // Each person lands on their own page: the academy on the results, drivers on their progress.
  if (student) redirect(isAdmin(student) ? callbackUrl ?? "/dashboard" : callbackUrl && callbackUrl !== "/dashboard" ? callbackUrl : "/learn");
  const reviewAvailable = reviewAccessConfigured();
  const enabled = Boolean(process.env.NEXTAUTH_SECRET && (process.env.NEXT_PUBLIC_API_URL || reviewAvailable));
  const { course, school } = academyLinks();
  return (
    <DriveShell>
      <section className="mx-auto grid w-full max-w-md gap-6 py-4 sm:py-10">
        <div className="grid justify-items-center gap-3 text-center">
          <Logo height={132} priority className="drop-shadow-[0_0_30px_rgb(241_189_42_/_0.2)]" />
          <h1 className="text-3xl font-extrabold sm:text-4xl">Sign in</h1>
          <p className="text-muted-foreground">{reviewAvailable ? "Use the email and access code you received from II Learn Academy." : "Use the email associated with your II Learn Academy account."}</p>
        </div>
        {launchEnabled() && (course ?? school) && (
          <a href={course ?? school} className="flex min-h-14 items-center gap-3 panel-gold px-4 text-sm transition-colors hover:brightness-125">
            <GraduationCap aria-hidden="true" className="size-5 shrink-0 text-gold" />
            <span><span className="font-semibold">Enrolled in the course?</span> Open the lesson from your course page — no separate sign-in needed.</span>
          </a>
        )}
        <div className="panel p-5 sm:p-7">
          <LoginForm callbackUrl={callbackUrl} reviewAvailable={reviewAvailable} enabled={enabled} />
          {!enabled && <p id="sign-in-unavailable" role="status" className="mt-4 text-sm text-muted-foreground">Sign-in isn&apos;t configured on this server yet.</p>}
        </div>
      </section>
    </DriveShell>
  );
}
