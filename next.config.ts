import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Summer camp registration moved from /registration to /summer-camp. Old
  // links (bookmarks, emails, sign-in callbacks) still land in the right place.
  async redirects() {
    return [
      { source: "/registration", destination: "/summer-camp", permanent: true },
      {
        source: "/registration/:path*",
        destination: "/summer-camp/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
