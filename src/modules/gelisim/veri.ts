// "Gelişim" ekranının veri katmanı: GitHub + Supabase, bölüm bölüm hata yalıtımıyla (sunucu tarafı).
import { getServiceSupabase } from "@/lib/supabase";
import { durumAyristir, type DurumOzeti } from "./durum";
import { GithubHatasi, githubOku, type PrSatiri } from "./github";
import { migrationAdi, migrationFarki } from "./migration";

export { ortamBilgisi } from "./ortam";

export type Bolum<T> = { durum: "tamam"; veri: T } | { durum: "yok"; neden: string };

export interface GelisimVerisi {
  github: Bolum<{ birlesen: PrSatiri[]; acik: PrSatiri[]; ozet: DurumOzeti }>;
  sayilar: Bolum<{ firma: number; urun: number; yayindakiKilavuz: number }>;
  migration: Bolum<{ eksik: string[] }>;
}

const VARSAYILAN_DEPO = "akastadijital/akilli-urun-merkezi";
const SERVIS_YOK = "Servis anahtarı yok";
const TTL_MS = 60_000;
const PANEL_FONKSIYONU_YOK =
  "Panel fonksiyonu yok: 20261209090000_ext_panel migration'ı veritabanına uygulanmamış (Ortak B uygular)";

// Önbellek: yalnızca her bölümü "tamam" olan sonuç 60 sn tutulur; hatalar hemen yeniden denenir.
let onbellek: { zaman: number; veri: GelisimVerisi } | null = null;
export function onbellegiSifirla() {
  onbellek = null;
}

async function sayilariOku(): Promise<GelisimVerisi["sayilar"]> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: SERVIS_YOK };
  try {
    const say = async (tablo: string, durum?: string) => {
      const sorgu = sb.from(tablo).select("id", { count: "exact", head: true });
      const { count, error } = await (durum ? sorgu.eq("status", durum) : sorgu);
      if (error) throw error;
      return count ?? 0;
    };
    const [firma, urun, yayindakiKilavuz] = await Promise.all([
      say("companies"),
      say("products"),
      say("manuals", "published"),
    ]);
    return { durum: "tamam", veri: { firma, urun, yayindakiKilavuz } };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}

async function uygulananlariOku(): Promise<{ ok: true; adlar: string[] } | { ok: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { ok: false, neden: SERVIS_YOK };
  try {
    const { data, error } = await sb.rpc("uygulanan_migrationlar");
    if (error?.code === "PGRST202") return { ok: false, neden: PANEL_FONKSIYONU_YOK };
    if (error) throw error;
    const adlar = (Array.isArray(data) ? data : []).filter((ad) => ad != null).map(String);
    return { ok: true, adlar };
  } catch {
    return { ok: false, neden: "Veritabanına ulaşılamadı" };
  }
}

async function hesapla(): Promise<GelisimVerisi> {
  const belirtec = process.env.GITHUB_TOKEN;
  const depo = process.env.GITHUB_DEPO || VARSAYILAN_DEPO;

  let github: GelisimVerisi["github"];
  let migrationDepo: string[] | null = null;
  let githubNeden = "";
  if (!belirtec) {
    githubNeden = "GitHub belirteci yok";
    github = { durum: "yok", neden: githubNeden };
  } else {
    try {
      const g = await githubOku(depo, belirtec);
      migrationDepo = g.migrationDosyalari.map(migrationAdi);
      github = {
        durum: "tamam",
        veri: { birlesen: g.birlesen, acik: g.acik, ozet: durumAyristir(g.durumMd, g.kararlarMd) },
      };
    } catch (e) {
      githubNeden = e instanceof GithubHatasi ? e.message : "GitHub'a ulaşılamadı";
      github = { durum: "yok", neden: githubNeden };
    }
  }

  const [sayilar, uygulanan] = await Promise.all([sayilariOku(), uygulananlariOku()]);

  let migration: GelisimVerisi["migration"];
  if (migrationDepo === null) migration = { durum: "yok", neden: githubNeden }; // GitHub önce denetlenir
  else if (!uygulanan.ok) migration = { durum: "yok", neden: uygulanan.neden };
  else migration = { durum: "tamam", veri: migrationFarki(migrationDepo, uygulanan.adlar) };

  return { github, sayilar, migration };
}

export async function gelisimVerisi(): Promise<GelisimVerisi> {
  if (onbellek && Date.now() - onbellek.zaman < TTL_MS) return onbellek.veri;
  const veri = await hesapla();
  if (veri.github.durum === "tamam" && veri.sayilar.durum === "tamam" && veri.migration.durum === "tamam")
    onbellek = { zaman: Date.now(), veri };
  return veri;
}
