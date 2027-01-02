/**
 * SEO: Dynamic sitemap.xml. Lists all public routes with priority and changeFrequency.
 * Served at /sitemap.xml. Submit this URL in Google Search Console and Bing Webmaster Tools.
 */
import type { MetadataRoute } from "next";
import { getBaseUrl } from "../lib/metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getBaseUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/upload`, changeFrequency: "daily", priority: 0.95 },
    { url: `${baseUrl}/feedback`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/privacy`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/terms`, changeFrequency: "monthly", priority: 0.4 },
  ];

  return staticRoutes;
}
