import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The stock counter has a staff view (/dashboard/stock) and an admin view
  // (/dashboard/admin/stock). Settings only exists in the admin view.
  async redirects() {
    return [
      { source: "/dashboard/stock/settings", destination: "/dashboard/admin/stock/settings", permanent: false },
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
