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
    };
    error?: "RefreshAccessTokenError" | "ReviewAccessExpired";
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
    error?: "RefreshAccessTokenError" | "ReviewAccessExpired";
  }
}
