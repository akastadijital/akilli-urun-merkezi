// Sahip: B (site). Arama motorları: iç panel, satış demoları ve API dizine girmez.
import type { MetadataRoute } from "next";
import { SITE_URL } from "./(site)/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/demo/", "/api/"] }],
    ...(SITE_URL ? { sitemap: `${SITE_URL}/sitemap.xml` } : {}),
  };
}
