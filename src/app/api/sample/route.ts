import { getBackendSession } from "@/features/auth/options";
import { getApiUrl } from "@/lib/api-url";

export async function GET() {
  try {
    const session = process.env.NEXTAUTH_SECRET ? await getBackendSession() : null;
    if (session?.error) return Response.json({ error: "Sign in again." }, { status: 401 });
    const headers = new Headers({ Accept: "application/json" });
    if (session?.backendToken) headers.set("Authorization", `Bearer ${session.backendToken}`);
    const result = await fetch(`${getApiUrl()}/sample`, {
      headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000),
    });
    if (!result.ok) return Response.json({ error: "Sample service request failed." }, { status: result.status });
    return Response.json(await result.json(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Sample service is unavailable." }, { status: 503 });
  }
}
