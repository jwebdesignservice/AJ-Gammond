import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The stock counter moved out of the admin area when operatives got access.
  async redirects() {
    return [
      { source: "/dashboard/admin/stock/:path*", destination: "/dashboard/stock/:path*", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
