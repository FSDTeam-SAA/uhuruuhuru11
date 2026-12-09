import Image from "next/image";
import { ArrowRight, Brain, Eye, Flame, Mic, ShieldCheck, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { DriveShell, Logo } from "@/features/learn-ii-drive/drive-shell";
import { driveIdentity } from "@/features/learn-ii-drive/server/access";
import { coachProfile } from "@/features/learn-ii-drive/server/coach-config";
import { loginDisabled } from "@/features/learn-ii-drive/server/config";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";

const pillars = [
  { icon: Eye, brand: "See it", text: "Watch a realistic road situation unfold from the driver's seat." },
  { icon: Brain, brand: "Learn it", text: "Understand what triggered it and how it feels in the moment." },
  { icon: Target, brand: "Experience it", text: "Make your own decision and see where it could lead." },
  { icon: Flame, brand: "Practice it", text: "Talk it through with your AI coach and watch the safer response." },
  { icon: ShieldCheck, brand: "Master it", text: "Lock in the key takeaway and carry it onto the road." },
];

export default async function Home() {
  const student = await driveIdentity().catch(() => null);
  const coach = coachProfile();
  const { course } = academyLinks();
  const canEnter = Boolean(student) || loginDisabled();
  return (
    <DriveShell links={
      canEnter
        ? <Button asChild className="min-h-11"><DocumentLink href="/learn">My lessons</DocumentLink></Button>
        : <Button asChild variant="outline" className="min-h-11"><DocumentLink href="/login">Sign in</DocumentLink></Button>
    }>
      <section className="panel relative overflow-hidden border-gold/40">
        <Image src="/images/learn-ii-drive-welcome.webp" alt="" fill priority sizes="100vw" className="object-cover opacity-30" />
        <div className="absolute inset-0 bg-[radial-gradient(40rem_28rem_at_82%_45%,rgb(15_122_37_/_0.55),transparent_70%),linear-gradient(90deg,#030704_8%,rgb(3_7_4_/_0.78)_55%,rgb(3_7_4_/_0.35))]" />
        <div className="relative grid items-center gap-6 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.15fr_0.85fr] lg:py-16">
          <div className="order-2 grid gap-6 lg:order-1">
            <p className="eyebrow">Interactive driving education</p>
            <h1 className="text-5xl font-black leading-[1.05] sm:text-6xl lg:text-7xl">Learn Smarter.<br /><span className="gold-text">Drive Safer.</span></h1>
            <p className="max-w-lg text-lg leading-relaxed text-muted-foreground">Your personal AI coach. Real-world situations. Better decisions.</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="min-h-12 px-7 text-base">
                <DocumentLink href={canEnter ? "/learn/road-rage" : "/login?callbackUrl=%2Flearn%2Froad-rage"}>Start the Road Rage lesson <ArrowRight aria-hidden="true" /></DocumentLink>
              </Button>
              {course && !student && <Button asChild variant="outline" className="min-h-12 px-6"><a href={course}>Open from my course</a></Button>}
            </div>
          </div>
          <div className="order-1 grid justify-items-center lg:order-2">
            <Logo height={360} priority className="h-56 w-auto drop-shadow-[0_0_40px_rgb(241_189_42_/_0.25)] sm:h-72 lg:h-[26rem]" />
          </div>
        </div>
      </section>

      <section aria-labelledby="method" className="grid gap-8 py-16">
        <div className="grid justify-items-center gap-3 text-center">
          <p className="eyebrow">The method</p>
          <h2 id="method" className="text-3xl font-extrabold sm:text-4xl">Five steps from moment to mastery</h2>
          <div className="gold-rule w-full max-w-xs" aria-hidden="true"><span className="size-2 rotate-45 bg-gold" /></div>
          <p className="max-w-xl text-muted-foreground">Every lesson follows the same path, so you build safe habits — not just memorize answers.</p>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {pillars.map(({ icon: Icon, brand, text }, index) => (
            <li key={brand} className="panel grid content-start gap-3 p-5">
              <span className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-brand-green/40 text-gold-light ring-1 ring-gold/40"><Icon aria-hidden="true" className="size-5" /></span>
                <span className="gold-text font-display text-3xl font-black">{index + 1}</span>
              </span>
              <h3 className="text-xl font-bold">{brand}.</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="coach" className="panel-gold mb-8 grid items-center gap-8 p-6 sm:p-10 md:grid-cols-[auto_1fr]">
        <Image src={coach.photo} alt={coach.photoAlt} width={160} height={160} className="size-32 rounded-2xl object-cover ring-2 ring-gold/60 sm:size-40" />
        <div className="grid gap-3">
          <p className="eyebrow">Your AI driving coach</p>
          <h2 id="coach" className="text-2xl font-extrabold sm:text-3xl">Ask out loud. Get real answers.</h2>
          <p className="leading-relaxed text-muted-foreground">
            {coach.name} explains your decisions, answers your follow-up questions and remembers what you&apos;ve discussed during the lesson. Tap the
            <Mic aria-label="microphone" className="mx-1 inline size-4 text-gold" />and speak, type, or share a photo of a road situation.
          </p>
          <p className="text-xs text-muted-foreground">The coach is AI-generated and grounded in approved lesson content. It doesn&apos;t replace a licensed instructor or the official driver handbook.</p>
        </div>
      </section>
    </DriveShell>
  );
}
