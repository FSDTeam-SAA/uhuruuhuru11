import type { CoachVoice } from "./contracts";

/**
 * Ready-made coaches a student can pick instead of using a photo. They are Anam's own stock avatars
 * (realistic, adult), so they animate without any setup. The first one is also the academy's coach
 * until an approved academy photo is configured.
 */
export const coachLibrary = [
  { id: "nour", name: "Nour", voice: "female", photo: "/coach/library/nour.webp", avatarId: "7c502c6c-cd62-401b-bec7-765d32a0769a" },
  { id: "marcus", name: "Marcus", voice: "male", photo: "/coach/library/marcus.webp", avatarId: "c8601ae3-9686-4f1f-8e32-7499b470f6b5" },
  { id: "denise", name: "Denise", voice: "female", photo: "/coach/library/denise.webp", avatarId: "4a9bef8d-25e2-4554-a6d7-21f2bd7089db" },
  { id: "gabriel", name: "Gabriel", voice: "male", photo: "/coach/library/gabriel.webp", avatarId: "6cc28442-cccd-42a8-b6e4-24b7210a09c5" },
  { id: "nora", name: "Nora", voice: "female", photo: "/coach/library/nora.webp", avatarId: "1adc3a8f-54d9-4d1d-ac4d-3364a67f66cc" },
  { id: "daniel", name: "Daniel", voice: "male", photo: "/coach/library/daniel.webp", avatarId: "6615addc-3203-4e6f-b867-13135177107a" },
] as const satisfies ReadonlyArray<{ id: string; name: string; voice: CoachVoice; photo: string; avatarId: string }>;

export type LibraryCoach = (typeof coachLibrary)[number];

export function libraryCoach(id: string | null): LibraryCoach | undefined {
  return coachLibrary.find((coach) => coach.id === id);
}
