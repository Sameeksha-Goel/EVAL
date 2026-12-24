import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native/WASM renderers used by report enclosures (PDF pages, iPhone HEIC); load from node_modules, don't bundle.
  serverExternalPackages: ["pdf-to-img", "pdfjs-dist", "@napi-rs/canvas", "heic-decode", "libheif-js"],
};

export default nextConfig;
