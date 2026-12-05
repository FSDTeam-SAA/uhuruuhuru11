import { getServerSession } from "next-auth";
import { cache } from "react";
import { authOptions } from "@/features/auth/options";
import { reviewIdentity } from "@/features/auth/review";
import { checkEnrollment } from "./learnworlds";

export const driveIdentity = cache(async () => {
  if (!process.env.NEXTAUTH_SECRET) return null;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.email || session.error) return null;
  if (session.user.review && !reviewIdentity(session.user.email)) return null;
  return {
    ...session.user,
    owner: `${session.user.review ? "review" : "backend"}:${session.user.id}`,
  };
});

export const learningAccess = cache(async () => {
  const student = await driveIdentity();
  if (!student) return { student, access: "signed-out" } as const;
  const access = student.review ? "review" : await checkEnrollment(student.email);
  return { student, access };
});

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !process.env.NEXTAUTH_URL) return false;
  try {
    return origin === new URL(process.env.NEXTAUTH_URL).origin;
  } catch {
    return false;
  }
}

export async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("A request body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => undefined);
        throw new Error("The request is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

export async function readJson(request: Request, limit = 4096): Promise<unknown> {
  return JSON.parse((await readBody(request, limit)).toString("utf8"));
}
