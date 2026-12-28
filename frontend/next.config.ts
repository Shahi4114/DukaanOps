import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // This app is never meant to be shown inside a frame. Besides clickjacking,
  // this stops a generated site in the builder preview from loading the app
  // inside its iframe (e.g. a link to "/" or `location.href = "/"`): the
  // browser blocks the frame instead.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
