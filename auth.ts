// Disable TLS certificate verification for LOCAL development only
// (needed when network SSL interception is present on dev machines)
if (process.env.NODE_ENV === 'development') {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

// Prevent a leftover localhost NEXTAUTH_URL / AUTH_URL from breaking production OAuth
if (process.env.NODE_ENV === 'production') {
  const isLocal = (val?: string) =>
    !!val && (val.includes('localhost') || val.includes('127.0.0.1'));
  const deployOrigin =
    (process.env.URL && !isLocal(process.env.URL) ? process.env.URL : undefined) ||
    (process.env.NEXT_PUBLIC_SITE_URL && !isLocal(process.env.NEXT_PUBLIC_SITE_URL)
      ? process.env.NEXT_PUBLIC_SITE_URL
      : undefined);

  if (isLocal(process.env.NEXTAUTH_URL)) {
    if (deployOrigin) process.env.NEXTAUTH_URL = deployOrigin;
    else delete process.env.NEXTAUTH_URL;
  }
  if (isLocal(process.env.AUTH_URL)) {
    if (deployOrigin) process.env.AUTH_URL = deployOrigin;
    else delete process.env.AUTH_URL;
  }
}

import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "prepbite-secret-key-change-in-production-2024",
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          prompt: "select_account",
          access_type: "offline",
          response_type: "code",
        },
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/",
    error: "/",
  },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.onboardingCompleted = (user as any).onboardingCompleted || false;
        token.hasSeenTutorial = (user as any).hasSeenTutorial || false;
      }
      if (trigger === 'update' && session) {
        if (session.onboardingCompleted !== undefined) token.onboardingCompleted = session.onboardingCompleted;
        if (session.hasSeenTutorial !== undefined) token.hasSeenTutorial = session.hasSeenTutorial;
      }
      return token;
    },
    async session({ session, token }) {
      if (session?.user) {
        (session.user as any).id = token.id as string;
        (session.user as any).onboardingCompleted = token.onboardingCompleted as boolean;
        (session.user as any).hasSeenTutorial = token.hasSeenTutorial as boolean;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      // Allows relative callback URLs and preserves query parameters (like checkout=1)
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        if (new URL(url).origin === baseUrl) return url;
      } catch {}
      return `${baseUrl}/auth-callback`;
    },
  },
  trustHost: true,
  debug: process.env.NODE_ENV === 'development',
});
