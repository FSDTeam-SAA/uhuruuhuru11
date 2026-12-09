"use client";

import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ callbackUrl, reviewAvailable, enabled = true }: { callbackUrl: string; reviewAvailable: boolean; enabled?: boolean }) {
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
        redirect: false, callbackUrl,
        email: form.get("email"), password: form.get("password"),
      });
      if (!result?.ok || result.error) {
        setError("Sign-in failed. Check your account details or contact the academy.");
        return;
      }
      window.location.assign(callbackUrl);
    } catch {
      setError("Sign-in is temporarily unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-5" onSubmit={submit} aria-busy={busy}>
      <div className="grid gap-2">
        <Label htmlFor="student-email">Email address</Label>
        <Input id="student-email" name="email" type="email" autoComplete="username" required maxLength={254} className="min-h-12" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="student-password">{reviewAvailable ? "Password or review code" : "Password"}</Label>
        <Input id="student-password" name="password" type="password" autoComplete="current-password" required maxLength={1024} className="min-h-12" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy || !enabled} aria-describedby={enabled ? undefined : "sign-in-unavailable"} className="min-h-12">
        {busy ? "Signing in…" : "Sign in"} <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
