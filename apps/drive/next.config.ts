import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export, served at atreyakamat.dev/drive: the root build copies it into the main site.
  output: "export",
  basePath: "/drive",
  trailingSlash: true,
  turbopack: {
    root: path.join(__dirname, "../.."),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
