import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LoginForm } from "@/features/auth/login-form";
import { reviewAccessConfigured } from "@/features/auth/review";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";
import { driveIdentity } from "@/features/learn-ii-drive/server/access";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}) {
  const query = await searchParams;
  const destinations = ["/dashboard", "/learn/coach", "/learn/practice"];
  const callbackUrl = typeof query.callbackUrl === "string" && destinations.includes(query.callbackUrl) ? query.callbackUrl : "/learn";
  const student = await driveIdentity();
  if (student) redirect(callbackUrl === "/dashboard" && student.role.toUpperCase() !== "ADMIN" ? "/learn" : callbackUrl);
  const reviewAvailable = reviewAccessConfigured();
  const enabled = Boolean(process.env.NEXTAUTH_SECRET && (process.env.NEXT_PUBLIC_API_URL || reviewAvailable));
  const { school } = academyLinks();
  return (
    <DriveShell>
      <section className="mx-auto grid max-w-md gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Sign in to learn</h1>
          <p className="mt-3 leading-relaxed text-muted-foreground">Use the email associated with your academy access.</p>
        </div>
        <Card className="p-5 sm:p-7">
          <LoginForm callbackUrl={callbackUrl} reviewAvailable={reviewAvailable} enabled={enabled} />
          {!enabled && <p id="sign-in-unavailable" role="status" className="text-sm text-muted-foreground">Student sign-in is currently unavailable. The form is available for layout review.</p>}
        </Card>
        {school ? <Link href={school} className="inline-flex min-h-11 w-fit items-center rounded text-primary underline underline-offset-4">Visit the academy to get access</Link> :
          <Button variant="outline" disabled className="min-h-11 w-fit">Visit the academy to get access</Button>}
      </section>
    </DriveShell>
  );
}
