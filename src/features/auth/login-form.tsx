"use client";

import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ callbackUrl, reviewAvailable, enabled = true }: { callbackUrl: string | null; reviewAvailable: boolean; enabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !enabled) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await signIn("credentials", {
        redirect: false,
        email: form.get("email"), password: form.get("password"),
      });
      if (!result?.ok || result.error) {
        setError(reviewAvailable
          ? "That email and access code don't match. Check both, or ask the academy for a new code."
          : "Sign-in failed. Check your account details or contact the academy.");
        setBusy(false);
        return;
      }
      // The sign-in page knows who this is now and opens the right page for them.
      window.location.assign(callbackUrl ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/login");
      return;
    } catch {
      setError("Sign-in is temporarily unavailable. Try again.");
    }
    setBusy(false);
  }

  return (
    <form className="grid gap-5" onSubmit={submit} aria-busy={busy}>
      <div className="grid gap-2">
        <Label htmlFor="student-email">Email address</Label>
        <Input id="student-email" name="email" type="email" autoComplete="username" required maxLength={254} className="min-h-12" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="student-password">{reviewAvailable ? "Password or access code" : "Password"}</Label>
        <Input id="student-password" name="password" type="password" autoComplete="current-password" required maxLength={1024} className="min-h-12" />
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm">{error}</p>}
      <Button type="submit" disabled={busy || !enabled} aria-describedby={enabled ? undefined : "sign-in-unavailable"} className="min-h-12">
        {busy ? "Signing in…" : "Sign in"} <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
