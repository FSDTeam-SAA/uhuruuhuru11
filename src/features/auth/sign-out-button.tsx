"use client";

import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return <Button variant="ghost" className="min-h-11" onClick={() => void signOut({ callbackUrl: "/" })}>Sign out</Button>;
}
