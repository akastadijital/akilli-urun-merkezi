// Sahip: A. Hiçbir onayda ve yayında geçmeyen 3D dosyasını herkese açık kovadan kaldırır: eski masaüstü sürümü dosyayı onaydan önce
// oraya koyuyordu, yarıda kalan yayın da kopya bırakabilir. Aslı özel kovada yoksa silinmez; veri kaybolmaz.
import type { SupabaseClient } from "@supabase/supabase-js";
import { GLB_YOLU } from "@/lib/glb-yolu";

/** Süren yayın işlemi (önce dosya, sonra kayıt) bitsin. */
const BEKLE_MS = 24 * 60 * 60 * 1000;

export async function onaysizGlbleriSil(sb: SupabaseClient, simdi = Date.now()): Promise<number> {
  const listele = async (kova: "kaynak" | "yayin", klasor: string) => {
    const hepsi: { name: string; id: string | null; created_at?: string | null }[] = [];
    for (let bas = 0; ; bas += 100) {
      const r = await sb.storage.from(kova).list(klasor, { limit: 100, offset: bas, sortBy: { column: "name", order: "asc" } });
      if (r.error) throw r.error;
      hepsi.push(...(r.data ?? []));
      if ((r.data ?? []).length < 100) return hepsi;
    }
  };
  // Onay kaydı olmayan eski modeller: birkaç satır; okunamazsa hiçbir şey silinmez.
  const eskiler = await sb.from("model_unapproved").select("model_3d_url, assets");
  if (eskiler.error) throw eskiler.error;
  const eskiAdresler = (eskiler.data ?? []).flatMap((x) => [x.model_3d_url as string | null, ...((x.assets ?? []) as { glb?: string }[]).map((a) => a.glb)]);
  let silinen = 0;
  for (const firma of (await listele("yayin", "")).filter((x) => x.id === null)) {
    const klasor = `${firma.name}/3d`;
    const eski = (await listele("yayin", klasor)).filter((x) => x.id !== null && GLB_YOLU.test(`${klasor}/${x.name}`) && Date.parse(x.created_at ?? "") < simdi - BEKLE_MS);
    if (eski.length === 0) continue;
    const asli = new Set((await listele("kaynak", klasor)).map((x) => x.name));
    for (const { name } of eski) {
      if (!asli.has(name)) continue;
      const yol = `${klasor}/${name}`;
      // Alan adı değil yol karşılaştırılır: sunucu depoya başka adresle bağlansa da yayındaki dosya "kullanılmıyor" sayılmaz.
      // Yolda joker karakter yok (GLB_YOLU).
      const son = `/yayin/${yol}`;
      if (eskiAdresler.some((a) => a?.endsWith(son))) continue;
      const kullanim = await Promise.all([
        sb.from("assets_3d").select("id").like("glb_url", `%${son}`).limit(1),
        sb.from("products").select("id").like("model_3d_url", `%${son}`).limit(1),
        sb.from("model_approvals").select("seq").like("glb_url", `%${son}`).limit(1),
      ]);
      // Okunamayan tablo (ör. migration uygulanmamış) "kullanılmıyor" sayılmaz.
      for (const k of kullanim) if (k.error) throw k.error;
      if (kullanim.some((k) => (k.data ?? []).length > 0)) continue;
      const s = await sb.storage.from("yayin").remove([yol]);
      if (s.error) throw s.error;
      silinen++;
    }
  }
  return silinen;
}
