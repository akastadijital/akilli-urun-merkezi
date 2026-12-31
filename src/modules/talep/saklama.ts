// Sahip: A. Süresi dolan PDF ekli istekler: önce dosya (Storage API), silindiği görülünce kayıt. Kural ve süre veritabanında
// (migration 20270108090000). Sürekli açık sunucuda günde bir çalışır (src/instrumentation.ts); aynı anda iki sunucuda çalışması zararsızdır.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceSupabase } from "@/lib/supabase";
import { onaysizGlbleriSil } from "@/modules/panel/glb-temizlik";

const GUN_MS = 24 * 60 * 60 * 1000;
const ILK_MS = 5 * 60 * 1000;

/** Kaydı olmayan istek eki bu kadar bekler: yarıda kalan yedek yüklemesi tamamlanabilsin. */
const SAHIPSIZ_MS = 7 * GUN_MS;

/**
 * Kaydı olmayan istek ekleri (ör. yarıda kalan yedek yüklemesi): saklama süresi kayıttan yürüdüğü için hiç silinmezdi.
 * Yalnızca `<firma>/istek/T-….pdf` biçimindeki dosyaya dokunur; kayıt okunamazsa hiçbir şey silinmez.
 */
export async function sahipsizEkleriSil(sb: SupabaseClient, simdi = Date.now()): Promise<number> {
  const kova = sb.storage.from("kaynak");
  const listele = async (onek: string) => {
    const hepsi: { name: string; id: string | null; created_at?: string | null }[] = [];
    for (let bas = 0; ; bas += 100) {
      const r = await kova.list(onek, { limit: 100, offset: bas, sortBy: { column: "name", order: "asc" } });
      if (r.error) throw r.error;
      hepsi.push(...(r.data ?? []));
      if ((r.data ?? []).length < 100) return hepsi;
    }
  };
  let silinen = 0;
  for (const firma of (await listele("")).filter((x) => x.id === null)) {
    const eski = (await listele(`${firma.name}/istek`)).filter((x) => x.id !== null && /^T-[2-9A-HJ-NP-Z]{6}\.pdf$/.test(x.name) && Date.parse(x.created_at ?? "") < simdi - SAHIPSIZ_MS);
    for (let i = 0; i < eski.length; i += 100) {
      const yollar = eski.slice(i, i + 100).map((x) => `${firma.name}/istek/${x.name}`);
      const k = await sb.from("requests").select("file_path").in("file_path", yollar);
      if (k.error) throw k.error;
      const kayitli = new Set((k.data ?? []).map((x) => x.file_path));
      const sahipsiz = yollar.filter((y) => !kayitli.has(y));
      if (sahipsiz.length === 0) continue;
      const s = await kova.remove(sahipsiz);
      if (s.error) throw s.error;
      silinen += sahipsiz.length;
    }
  }
  return silinen;
}

/** Silinen ve silinemeyen istek sayısı. Migration uygulanmamışsa hiçbir dosyaya dokunulmaz. */
export async function eskiIstekleriSil(sb: SupabaseClient): Promise<{ silinen: number; kalan: number }> {
  const l = await sb.rpc("suresi_gecen_istekler");
  if (l.error) throw l.error;
  const sonuc = { silinen: 0, kalan: 0 };
  for (const { no, file_path: yol } of (l.data ?? []) as { no: string; file_path: string }[]) {
    const kova = sb.storage.from("kaynak");
    const [klasor, ad] = [yol.slice(0, yol.lastIndexOf("/")), yol.slice(yol.lastIndexOf("/") + 1)];
    const s = await kova.remove([yol]);
    // Silme isteği yetki ya da ağ yüzünden sessizce etkisiz kalabilir: dosyanın gerçekten gittiği listeden görülür.
    const kaldi = s.error ? null : await kova.list(klasor, { search: ad, limit: 100 });
    if (!kaldi || kaldi.error || (kaldi.data ?? []).some((x) => x.name === ad)) {
      sonuc.kalan++;
      continue;
    }
    const k = await sb.rpc("istek_sil", { p_no: no });
    if (k.error || k.data !== true) sonuc.kalan++;
    else sonuc.silinen++;
  }
  return sonuc;
}

async function calistir() {
  const sb = getServiceSupabase({ yapan: "Saklama süresi" });
  if (!sb) return;
  try {
    const s = await eskiIstekleriSil(sb);
    if (s.silinen || s.kalan) console.info(`saklama: ${s.silinen} istek silindi, ${s.kalan} silinemedi`);
    const n = await sahipsizEkleriSil(sb);
    if (n) console.info(`saklama: kaydı olmayan ${n} istek eki silindi`);
  } catch (e) {
    // Sunucu etkilenmez; ertesi gün yeniden denenir, geciken silmeyi supabase/denetim.sql gösterir.
    console.error("saklama: istek dosyaları silinemedi", (e as { code?: string }).code ?? "");
  }
  try {
    const g = await onaysizGlbleriSil(sb);
    if (g) console.info(`saklama: onaysız ${g} 3D dosyası açık kovadan kaldırıldı`);
  } catch (e) {
    console.error("saklama: onaysız 3D dosyaları denetlenemedi", (e as { code?: string }).code ?? "");
  }
}

/** Sunucu açılınca bir kez çağrılır. Zamanlayıcılar sürecin kapanmasını engellemez. */
export function saklamaZamanla(): void {
  setTimeout(() => {
    void calistir();
    setInterval(() => void calistir(), GUN_MS).unref();
  }, ILK_MS).unref();
}
