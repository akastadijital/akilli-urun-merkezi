// Sahip: A. Teslimden önceki tek kontrol listesi (saf): müşteriye eksik iş verilmesin. Engellemez; eksikleri adıyla söyler.
import type { UyumSonucu } from "@/lib/uyum/denetim";
import type { Is } from "./liste";

export interface TeslimMaddesi {
  ad: string;
  durum: "tamam" | "bak" | "eksik" | "istege-bagli";
  aciklama: string;
  href: string | null;
  duzelt?: string;
}

export interface TeslimGirdisi {
  firma: string;
  /** Bu firmanın "teslim" dışındaki işleri */
  isler: Is[];
  yayinda: string[];
  yayinda3d: number;
  bekleyen: string[];
  uyum: { slug: string; ad: string; sonuc: UyumSonucu }[] | null;
  servisVar: boolean;
  /** QR'ın tam adresi (firmanın alan adı ya da site); null: QR göreli adres taşır, basılamaz */
  kok: string | null;
  musteriSayfasi: boolean;
}

export function teslimListesi(g: TeslimGirdisi): TeslimMaddesi[] {
  const yol = `/admin/firmalar/${g.firma}`;
  const ceviri = g.isler.filter((i) => i.href.includes("/ceviri/"));
  const uyumsuz = g.uyum?.filter((u) => u.sonuc.genel === "eksik") ?? [];
  const bakilacak = g.uyum?.filter((u) => u.sonuc.genel === "uyari") ?? [];
  // Yalnızca sayı: ayrıntı Uyum ekranında (çok ürünlü firmada liste uzamasın).
  const sayisi = (u: { ad: string; sonuc: UyumSonucu }, d: "eksik" | "uyari", ne: string) => `${u.ad}: ${u.sonuc.sayim[d]} ${ne}`;
  return [
    {
      ad: "Ürünler yayında",
      durum: g.yayinda.length > 0 && g.bekleyen.length === 0 ? "tamam" : "eksik",
      aciklama: g.bekleyen.length > 0 ? `Yayında değil: ${g.bekleyen.join(", ")}` : g.yayinda.length > 0 ? `${g.yayinda.length} ürün, üretici onaylı` : "Yayında ürün yok",
      href: g.bekleyen.length > 0 || g.yayinda.length === 0 ? `/admin/kurulum/${g.firma}` : null,
      duzelt: "Kuruluma git",
    },
    {
      ad: "Çeviriler tamam",
      durum: ceviri.length > 0 ? "eksik" : "tamam",
      aciklama: ceviri.length > 0 ? ceviri.map((i) => `${i.urunAd}: ${i.ne}`).join("; ") : "Yarım kalan çeviri yok",
      href: ceviri[0]?.href ?? null,
      duzelt: "Çeviriyi aç",
    },
    {
      ad: "2023/1230 şartları",
      durum: g.uyum === null || uyumsuz.length > 0 ? "eksik" : bakilacak.length > 0 ? "bak" : "tamam",
      aciklama:
        g.uyum === null
          ? "Okunamadı"
          : uyumsuz.length > 0
            ? uyumsuz.map((u) => sayisi(u, "eksik", "eksik")).join(", ")
            : bakilacak.length > 0
              ? bakilacak.map((u) => sayisi(u, "uyari", "madde gözden geçirilecek")).join(", ")
              : "Bütün şartlar karşılanıyor",
      href: g.uyum === null || uyumsuz.length + bakilacak.length > 0 ? `/admin/uyum?firma=${g.firma}` : null,
      duzelt: "Uyumu aç",
    },
    { ad: "Servis iletişimi", durum: g.servisVar ? "tamam" : "eksik", aciklama: g.servisVar ? "Asistan bilmediği soruyu üreticinin servisine yönlendirir" : "WhatsApp ya da e-posta girilmedi", href: g.servisVar ? null : `${yol}#ayarlar`, duzelt: "Ayarları aç" },
    {
      ad: "QR adresi",
      durum: g.kok ? "tamam" : "eksik",
      aciklama: g.kok ? `QR'lar ${g.kok.replace(/^https?:\/\//, "")} adresini taşır` : "Site ya da firma alan adı yok; QR'ları basmayın",
      href: g.kok ? null : `${yol}#ayarlar`,
      duzelt: "Alan adını gir",
    },
    { ad: "Müşteri sayfası", durum: g.musteriSayfasi ? "tamam" : "istege-bagli", aciklama: g.musteriSayfasi ? "Bağlantı açık" : "İsteğe bağlı: üretici raporunu ve dosyalarını kendi sayfasından görür", href: g.musteriSayfasi ? null : `${yol}#ayarlar`, duzelt: "Bağlantı oluştur" },
    { ad: "3D model", durum: g.yayinda3d === g.yayinda.length && g.yayinda3d > 0 ? "tamam" : "istege-bagli", aciklama: `${g.yayinda.length} üründen ${g.yayinda3d} tanesinde var`, href: null },
  ];
}
