/**
 * Site configuration - loaded from environment variables
 *
 * Future: This can be extended to load from database for admin-editable branding
 * by creating a getSiteConfig() async function that checks DB first, falls back to env vars
 */
export const siteConfig = {
  name: process.env.NEXT_PUBLIC_SITE_NAME ?? "Camp Registration",
  tagline: process.env.NEXT_PUBLIC_SITE_TAGLINE ?? "Register for camp today",
  description:
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION ?? "Camp registration portal",
  /** Shown to families who need to call the office, e.g. after sign-up closes. */
  contactPhone: process.env.NEXT_PUBLIC_CONTACT_PHONE || undefined,
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || undefined,
  // Future additions:
  // logoUrl: process.env.NEXT_PUBLIC_LOGO_URL,
  // primaryColor: process.env.NEXT_PUBLIC_PRIMARY_COLOR,
};
