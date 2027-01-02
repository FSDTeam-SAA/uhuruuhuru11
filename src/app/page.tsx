import Image from "next/image";
import { ArrowRight, Mic, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { DriveShell, Logo } from "@/features/learn-ii-drive/drive-shell";
import { ForkIcon, HandbookIcon, ShieldLanesIcon, WheelCoachIcon, WindshieldIcon } from "@/features/learn-ii-drive/ui/method-icons";
import { NavLinks } from "@/features/learn-ii-drive/ui/nav-links";
import { driveIdentity, isAdmin } from "@/features/learn-ii-drive/server/access";
import { coachProfile } from "@/features/learn-ii-drive/server/coach-config";
import { loginDisabled, realtimeEnabled } from "@/features/learn-ii-drive/server/config";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";

const pillars = [
  { icon: WindshieldIcon, brand: "II SEE", text: "Watch a realistic road situation unfold from the driver's seat." },
  { icon: HandbookIcon, brand: "II LEARN", text: "Understand what triggered it and how it feels in the moment." },
  { icon: ForkIcon, brand: "II EXPERIENCE", text: "Make your own decision and see where it could lead." },
  { icon: WheelCoachIcon, brand: "II PRACTICE", text: "Talk it through with your AI coach and watch the safer response." },
  { icon: ShieldLanesIcon, brand: "II MASTER", text: "Lock in the key takeaway and carry it onto the road." },
];

export default async function Home() {
  const student = await driveIdentity().catch(() => null);
  const coach = coachProfile();
  const video = realtimeEnabled() && coach.avatar.status === "ready";
  const { course } = academyLinks();
  const canEnter = Boolean(student) || loginDisabled();
  return (
    <DriveShell links={
      canEnter
        ? <NavLinks admin={student !== null && isAdmin(student)} />
        : <Button asChild variant="outline" className="min-h-11"><DocumentLink href="/login">Sign in</DocumentLink></Button>
    }>
      {/*
        * Two designs share this markup (one h1, one logo download): below `lg` the centred emerald cover,
        * from `lg` up the two-column cover with the sunset photo and the logo on the right.
        */}
      <section className="panel relative isolate overflow-hidden border-gold/50 lg:border-gold/40">
        <div aria-hidden="true" className="hero-emerald absolute inset-0 lg:hidden" />
        {/* Below `lg`, a luminosity blend turns the sunset photo into faint green hills and road lines over the emerald wash. */}
        <Image src="/images/learn-ii-drive-welcome.webp" alt="" fill priority sizes="100vw" className="object-cover opacity-20 mix-blend-luminosity lg:opacity-30 lg:mix-blend-normal" />
        <div aria-hidden="true" className="hero-vignette absolute inset-0 lg:hidden" />
        <div aria-hidden="true" className="absolute inset-0 hidden bg-[radial-gradient(40rem_28rem_at_82%_45%,rgb(15_122_37_/_0.55),transparent_70%),linear-gradient(90deg,#030704_8%,rgb(3_7_4_/_0.78)_55%,rgb(3_7_4_/_0.35))] lg:block" />
        <div className="relative grid gap-8 px-6 pb-10 pt-8 sm:px-10 sm:pb-14 sm:pt-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-6 lg:py-16">
          <Logo height={360} priority className="h-60 w-auto justify-self-center drop-shadow-[0_0_40px_rgb(241_189_42_/_0.25)] sm:h-72 lg:order-2 lg:h-[26rem]" />
          <div className="grid gap-6 md:justify-items-center md:text-center lg:order-1 lg:justify-items-stretch lg:text-left">
            <p className="eyebrow">Interactive driving education</p>
            <h1 className="text-[clamp(2.25rem,calc(15vw-0.75rem),3rem)] font-black leading-[1.08] max-lg:gold-outline-text sm:text-6xl lg:text-7xl lg:leading-[1.05]">
              Learn Better,<br /> <span className="lg:gold-text">Drive Better</span>
            </h1>
            <p className="max-w-lg text-lg leading-relaxed text-muted-foreground md:max-w-2xl lg:max-w-lg">Your personal AI coach. Real-world situations. Better decisions.</p>
            <div className="flex flex-wrap gap-3 md:justify-center lg:justify-start">
              <Button asChild className="min-h-12 px-7 text-base">
                <DocumentLink href={canEnter ? "/learn/road-rage" : "/login?callbackUrl=%2Flearn%2Froad-rage"}>Start the Road Rage lesson <ArrowRight aria-hidden="true" /></DocumentLink>
              </Button>
              {course && !student && <Button asChild variant="outline" className="min-h-12 px-6"><a href={course}>Open from my course</a></Button>}
            </div>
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
        <ol className="mx-auto grid w-full max-w-2xl gap-4">
          {pillars.map(({ icon: Icon, brand, text }, index) => {
            const [mark, ...name] = brand.split(" ");
            return (
              <li key={brand} className="panel grid grid-cols-[auto_1fr_auto] items-start gap-4 p-4 sm:gap-5 sm:p-5">
                <span className="grid size-16 place-items-center rounded-xl bg-brand-green/40 text-gold-light ring-1 ring-gold/40 sm:size-[4.5rem]">
                  <Icon className="size-11 sm:size-12" />
                </span>
                <div className="grid gap-1">
                  <h3 className="text-xl font-bold text-foreground"><span className="text-gold">{mark}</span> {name.join(" ")}.</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
                </div>
                <span aria-hidden="true" className="gold-text font-display text-3xl font-black">{index + 1}</span>
              </li>
            );
          })}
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
          <Button asChild className="min-h-12 px-6 text-base sm:justify-self-start">
            <DocumentLink href={canEnter ? "/learn/coach" : "/login?callbackUrl=%2Flearn%2Fcoach"}>{video ? <Video aria-hidden="true" /> : <Mic aria-hidden="true" />} {video ? "Video call with" : "Talk to"} {coach.name}</DocumentLink>
          </Button>
          <p className="text-xs text-muted-foreground">The coach is AI-generated and grounded in approved lesson content. It doesn&apos;t replace a licensed instructor or the official driver handbook.</p>
        </div>
      </section>
    </DriveShell>
  );
}
