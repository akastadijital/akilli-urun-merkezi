// Sahip: A. Süresi dolan PDF ekli istekler: önce dosya (Storage API), silindiği görülünce kayıt. Kural ve süre veritabanında
// (migration 20270108090000). Sürekli açık sunucuda günde bir çalışır (src/instrumentation.ts); aynı anda iki sunucuda çalışması zararsızdır.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceSupabase } from "@/lib/supabase";

const GUN_MS = 24 * 60 * 60 * 1000;
const ILK_MS = 5 * 60 * 1000;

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
  } catch (e) {
    // Sunucu etkilenmez; ertesi gün yeniden denenir, geciken silmeyi supabase/denetim.sql gösterir.
    console.error("saklama: istek dosyaları silinemedi", (e as { code?: string }).code ?? "");
  }
}

/** Sunucu açılınca bir kez çağrılır. Zamanlayıcılar sürecin kapanmasını engellemez. */
export function saklamaZamanla(): void {
  setTimeout(() => {
    void calistir();
    setInterval(() => void calistir(), GUN_MS).unref();
  }, ILK_MS).unref();
}
