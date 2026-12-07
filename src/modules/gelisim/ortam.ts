// Masaüstü kabuğunun (masaustu/src/sunucu.ts) verdiği ortam değişkenlerini okur.

export function ortamBilgisi(): {
  ortam: "TEST" | "CANLI" | "GELİŞTİRME";
  surum: string | null;
  guncelleme: "guncel" | "denetlenemedi" | null;
  kim: "A" | "B" | null;
} {
  const e = process.env;
  const ortam = e.UYGULAMA_ORTAMI === "canli" ? "CANLI" : e.UYGULAMA_ORTAMI === "test" ? "TEST" : "GELİŞTİRME";
  const guncelleme =
    e.GUNCELLEME_DURUMU === "guncel" || e.GUNCELLEME_DURUMU === "denetlenemedi" ? e.GUNCELLEME_DURUMU : null;
  const kim = e.UYGULAMA_KULLANICI === "A" || e.UYGULAMA_KULLANICI === "B" ? e.UYGULAMA_KULLANICI : null;
  return { ortam, surum: e.UYGULAMA_SURUMU || null, guncelleme, kim };
}
