import { getServerSession, type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { getApiUrl } from "@/lib/api-url";
import { refreshAccessToken } from "@/features/auth/api/refresh-token.api";
import { accountCode, reviewIdentity, validateReviewCredentials } from "./review";
import { verifyLaunchToken } from "@/features/learn-ii-drive/server/launch";
import { consumeLaunchNonce } from "@/features/learn-ii-drive/server/lesson-store";
import { allowAction, driveStoreConfigured } from "@/features/learn-ii-drive/server/store";

/** A launch session lasts one study sitting; afterwards the student relaunches from the course. */
const launchSessionMs = 8 * 60 * 60 * 1000;
/** An admin sees every driver's results, so their sign-in does not last for weeks. */
const adminSessionMs = 12 * 60 * 60 * 1000;

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(1024),
});
const loginResponseSchema = z.object({
  data: z.object({
    user: z
      .object({
        _id: z.string().min(1).optional(),
        id: z.string().min(1).optional(),
        name: z.string(),
        email: z.string().email(),
        profileImage: z.string().nullish(),
        role: z.string().min(1),
        refreshToken: z.string().min(1),
      })
      .refine((user) => Boolean(user._id || user.id)),
    accessToken: z.string().min(1),
  }),
});

export const authOptions: NextAuthOptions = {
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        if (accountCode(parsed.data.password)) {
          // Slows down guessing. The email is what an attacker would hold fixed, so attempts are counted per email.
          if (driveStoreConfigured() && !(await allowAction("code-sign-in", parsed.data.email.toLowerCase(), 20, 15 * 60_000))) return null;
          const review = validateReviewCredentials(parsed.data.email, parsed.data.password);
          if (review) {
            return {
              id: review.email,
              name: review.name,
              email: review.email,
              image: "",
              role: review.role,
              token: "",
              refreshToken: "",
              reviewProof: review.codeSha256,
            };
          }
          return null;
        }

        try {
          const res = await fetch(`${getApiUrl()}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(parsed.data),
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) return null;
          const { data } = loginResponseSchema.parse(await res.json());
          const { user } = data;
          return {
            id: (user._id || user.id)!,
            name: user.name,
            email: user.email,
            image: user.profileImage ?? "",
            role: user.role,
            token: data.accessToken,
            refreshToken: user.refreshToken,
          };
        } catch {
          return null;
        }
      },
    }),
    CredentialsProvider({
      id: "learnworlds-launch",
      name: "Course launch",
      credentials: { token: { label: "Launch token", type: "text" } },
      async authorize(credentials) {
        const token = z.object({ token: z.string().min(1).max(4096) }).safeParse(credentials);
        if (!token.success || !driveStoreConfigured()) return null;
        const result = verifyLaunchToken(token.data.token);
        if (!result.ok) return null;
        const { claims } = result;
        // Each launch link works once, so a copied or logged URL cannot be replayed.
        if (!(await consumeLaunchNonce(claims.jti, claims.exp * 1000))) return null;
        return {
          id: claims.sub,
          name: claims.name,
          email: claims.email.toLowerCase(),
          image: "",
          role: "USER",
          token: "",
          refreshToken: "",
          launch: true,
        };
      },
    }),
  ],

  session: {
    strategy: "jwt",
  },

  callbacks: {
    async jwt({ token, user }) {
      // Initial sign in
      if (user) {
        return {
          ...token,
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
          accessToken: user.token,
          refreshToken: user.refreshToken,
          accessTokenExpires: Date.now() + 60 * 60 * 1000, // Default 1 hour expiry
          ...(user.reviewProof ? { reviewProof: user.reviewProof, signedInAt: Date.now() } : {}),
          ...(user.launch ? { launch: true, launchExpires: Date.now() + launchSessionMs } : {}),
        };
      }

      if (token.launch) {
        return { ...token, error: Date.now() < (token.launchExpires ?? 0) ? undefined : "LaunchExpired" };
      }

      if (token.reviewProof) {
        const review = reviewIdentity(token.email);
        // The role is read again each time, so removing admin access takes effect at once.
        const role = review?.role ?? "USER";
        const current = review?.codeSha256 === token.reviewProof
          && (role !== "ADMIN" || Date.now() < (token.signedInAt ?? 0) + adminSessionMs);
        return { ...token, role, error: current ? undefined : "ReviewAccessExpired" };
      }

      // Identity and permissions come only from the authenticated backend.
      // Client-supplied session updates must never overwrite signed claims.
      // Return previous token if the access token has not expired yet
      if (Date.now() < token.accessTokenExpires) {
        return token;
      }

      // Access token has expired, try to update it
      try {
        const refreshedTokens = await refreshAccessToken(token.refreshToken);

        if (!refreshedTokens.status) {
          throw refreshedTokens;
        }

        return {
          ...token,
          accessToken: refreshedTokens.data.accessToken,
          error: undefined,
          accessTokenExpires: Date.now() + 60 * 60 * 1000, // Update expiration
          refreshToken: refreshedTokens.data.refreshToken || token.refreshToken, // Fallback to old refresh token
        };
      } catch {
        return {
          ...token,
          error: "RefreshAccessTokenError",
        };
      }
    },

    async session({ session, token }) {
      if (token) {
        session.user = {
          ...session.user,
          id: token.id,
          name: token.name,
          email: token.email,
          image: token.image,
          role: token.role,
          ...(token.reviewProof ? { review: true } : {}),
          ...(token.launch ? { launch: true } : {}),
        };
        session.error = token.error;
      }
      return session;
    },
  },

  useSecureCookies: process.env.NODE_ENV === "production",
  secret: process.env.NEXTAUTH_SECRET,
};

export async function getBackendSession() {
  const session = await getServerSession({
    ...authOptions,
    callbacks: {
      ...authOptions.callbacks,
      session: async ({ session, token }) => ({
        ...session,
        // This session projection is used only by the server's backend adapter.
        backendToken: !token.error && !token.reviewProof && !token.launch ? token.accessToken : undefined,
        error: token.error,
      }),
    },
  });
  const parsed = z.object({ backendToken: z.string().optional(), error: z.string().optional() }).safeParse(session);
  return parsed.success ? parsed.data : null;
}
