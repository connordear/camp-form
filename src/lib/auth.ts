import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin, lastLoginMethod } from "better-auth/plugins";
import { db } from "@/lib/data/db";
import {
  generatePasswordResetEmailHtml,
  generateVerificationEmailHtml,
  sendEmail,
} from "@/lib/email";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      void sendEmail({
        to: user.email,
        subject: "Reset Your Password",
        text: `Click the link to reset your password: ${url}`,
        html: generatePasswordResetEmailHtml(url),
      });
    },
    onPasswordReset: async ({ user }) => {
      console.log(`Password for user ${user.email} has been reset.`);
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      void sendEmail({
        to: user.email,
        subject: "Verify Your Email Address",
        text: `Click the link to verify your email: ${url}`,
        html: generateVerificationEmailHtml(url),
      });
    },
    // The verification link returns to the callbackURL passed on each sign-up
    // or sign-in call (see src/lib/redirect.ts). This is only a fallback.
    callbackURL: "/summer-camp/overview",
    autoSignInAfterVerification: true,
  },
  socialProviders: {
    google: {
      // biome-ignore lint/style/noNonNullAssertion: read at import time; throwing here would break `next build` where the var isn't set
      clientId: process.env.GOOGLE_CLIENT_ID!,
      // biome-ignore lint/style/noNonNullAssertion: as above
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },
  plugins: [
    admin(), // For role-based access control
    lastLoginMethod(), // Track last authentication method used
    nextCookies(), // Auto-set cookies in server actions; must stay last
  ],
});

export type Session = typeof auth.$Infer.Session;
