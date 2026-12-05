// src/Providers/Provider.tsx

"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";

export default function Provider({
  children,
  authConfigured,
}: {
  children: ReactNode;
  authConfigured: boolean;
}) {
  return (
    <SessionProvider session={authConfigured ? undefined : null}>
      {children}
    </SessionProvider>
  );
}
