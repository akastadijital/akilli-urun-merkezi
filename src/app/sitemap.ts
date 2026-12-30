// Sahip: B (site). Kalıcı adres (SITE_URL) belli olmadan site haritası boş kalır; göreli adres geçersizdir.
import type { MetadataRoute } from "next";
import { SITE_URL } from "./(site)/site";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  return [
    { url: `${SITE_URL}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE_URL}/dogal-tas`, changeFrequency: "monthly", priority: 0.7 },
  ];
}
