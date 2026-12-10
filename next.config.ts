import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Profile photos, shrunk to the size of the circle they're shown in.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/avatars/**',
      },
    ],
    // A new photo gets a new address, so the small copies can be kept a month.
    minimumCacheTTL: 2678400,
  },
  experimental: {
    turbopackFileSystemCacheForDev: false,
    // Keep pages you've just looked at in the phone's memory, so going back
    // to one is instant. Anything a member changes clears this straight away;
    // other members' changes show up within this many seconds.
    staleTimes: { dynamic: 30, static: 120 },
    // Lets a tapped cover glide into place on the book's page.
    viewTransition: true,
  },
};

export default nextConfig;
