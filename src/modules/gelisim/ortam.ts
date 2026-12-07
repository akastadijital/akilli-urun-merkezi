// Masaüstü kabuğunun (masaustu/src/sunucu.ts) verdiği ortam değişkenlerini okur.

export function ortamBilgisi(): {
  ortam: "TEST" | "CANLI" | "GELİŞTİRME";
  surum: string | null;
  guncelleme: "guncel" | "denetlenemedi" | null;
} {
  const e = process.env;
  const ortam = e.UYGULAMA_ORTAMI === "canli" ? "CANLI" : e.UYGULAMA_ORTAMI === "test" ? "TEST" : "GELİŞTİRME";
  const guncelleme =
    e.GUNCELLEME_DURUMU === "guncel" || e.GUNCELLEME_DURUMU === "denetlenemedi" ? e.GUNCELLEME_DURUMU : null;
  return { ortam, surum: e.UYGULAMA_SURUMU || null, guncelleme };
}
