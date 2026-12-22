const config = {
  env: { NEXT_PUBLIC_VERCEL_LIMITS: process.env.VERCEL === "1" ? "1" : "0" },
  outputFileTracingIncludes: {
    "/api/*": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  devIndicators: false,
  serverExternalPackages: ["ffmpeg-static"],
  poweredByHeader: false,
};
export default config;
