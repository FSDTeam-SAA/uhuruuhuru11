import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      image: string;
      role: "admin" | "user" | string;
      review?: boolean;
      launch?: boolean;
    };
    error?: "RefreshAccessTokenError" | "ReviewAccessExpired" | "LaunchExpired";
  }

  interface User {
    id: string;
    name: string;
    email: string;
    image: string;
    role: "admin" | "user" | string;
    token: string;
    refreshToken: string;
    reviewProof?: string;
    launch?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    name: string;
    email: string;
    image: string;
    role: "admin" | "user" | string;
    accessToken: string;
    refreshToken: string;
    accessTokenExpires: number;
    reviewProof?: string;
    signedInAt?: number;
    launch?: boolean;
    launchExpires?: number;
    error?: "RefreshAccessTokenError" | "ReviewAccessExpired" | "LaunchExpired";
  }
}
