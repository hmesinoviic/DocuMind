import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "pricing", "faq", "contact", "terms", "privacy", "cookies"].map(
    (p) => ({ url: "https://documind.hmesinovic.dev/" + p }),
  );
}
