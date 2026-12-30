// Paketin baglandigi ortam (herkese acik degerler). CANLI pakette eksik ya da yanlis adres derlemeyi durdurur.
import { acikAnahtarMi } from "../../scripts/canli/acik-anahtar.mjs";

export function yapilandirma(e) {
  const supabaseUrl = e.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (e.MASAUSTU_ORTAM !== "canli") return { ortam: "test", supabaseUrl, siteUrl: "" };
  const site = e.SITE_URL ?? "";
  let u = null;
  try {
    u = new URL(site);
  } catch {
    // asagida soylenir
  }
  if (!u || u.protocol !== "https:" || u.origin !== site || !u.hostname.includes(".")) throw new Error("SITE_URL https://alan-adi biciminde olmali (sonda / ve yol yok).");
  if (!supabaseUrl) throw new Error("CANLI Supabase adresi gerekli.");
  if (!acikAnahtarMi(e.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "")) throw new Error("CANLI_SUPABASE_PUBLISHABLE yayinlanabilir (sb_publishable_ ya da anon) anahtar olmali; servis anahtari girilmez.");
  if (supabaseUrl.replace(/\/+$/, "") === (e.TEST_SUPABASE_URL ?? "").replace(/\/+$/, "")) throw new Error("CANLI Supabase adresi TEST ile ayni.");
  return { ortam: "canli", supabaseUrl, siteUrl: site };
}
