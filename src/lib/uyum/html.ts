// Sahip: A. Uyum dosyasının tek dosyalık HTML'i (teslim paketi). Ekrandaki belge: src/app/admin/uyum/dosya/Belge.tsx.
import { onayKaniti } from "@/lib/onay-kaniti";
import { esc } from "@/lib/export/html";
import { bugunTr } from "@/lib/tarih";
import { uyumDenetle, type UyumGirdisi } from "./denetim";
import { dilAdi } from "./diller";

const YAZI = { tamam: "Tamam", uyari: "Gözden geçir", eksik: "Eksik" } as const;
const DURUM = { published: "yayında", draft: "hazırlanıyor", superseded: "önceki revizyon" } as const;
const tarih = (iso: string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(new Date(iso));

export function uyumHtml(g: UyumGirdisi, kok: string | null): string {
  const s = uyumDenetle(g);
  const ad = `${g.firma.ad} · ${g.urun.ad} ${g.urun.model}`;
  const satir = (h: (string | null | undefined)[]) => `<tr>${h.map((x) => `<td>${esc(x || "—")}</td>`).join("")}</tr>`;
  const tablo = (baslik: string[], satirlar: string[]) => `<table>\n<tr>${baslik.map((b) => `<th>${b}</th>`).join("")}</tr>\n${satirlar.join("\n")}\n</table>`;
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Uyum dosyası: ${esc(ad)}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;max-width:50rem;margin:0 auto;padding:1rem;color:#111;overflow-wrap:anywhere}h1{font-size:1.4rem}h2{font-size:1.05rem;margin-top:1.5rem}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:.35rem .5rem .35rem 0;text-align:left;vertical-align:top}@page{size:A4;margin:14mm}tr{break-inside:avoid}</style>
</head>
<body>
<p>Uyum dosyası · 2023/1230 dijital kullanım kılavuzu</p>
<h1>${esc(ad)}</h1>
<p>Denetim tarihi: ${esc(bugunTr())} · Genel durum: <strong>${YAZI[s.genel]}</strong><br>Seri aralığı: ${esc(g.urun.seriAraligi ?? "tanımlı değil")}<br>Kalıcı QR adresi: ${esc(`${kok ?? ""}/p/${g.urun.slug}`)}</p>
<h2>Kılavuz revizyonları ve onaylar</h2>
${tablo(["Dil", "Revizyon", "Durum", "Onaylayan", "Onay tarihi", "Kanıt"], g.kilavuzlar.map((k) => satir([dilAdi(String(k.dil)), k.revizyon, DURUM[k.durum], k.onaylayan, k.onayZamani ? tarih(k.onayZamani) : null, k.onaylayan ? (onayKaniti({ not: k.onayNotu, baglanti: k.onayBaglantisi === true })?.replace(/^Kanıt: /, "") ?? "kayıtlı değil") : null])))}
<h2>Madde madde durum</h2>
${tablo(["Durum", "Şart ve kanıt", "Dayanak"], s.maddeler.map((m) => satir([YAZI[m.durum], `${m.baslik}. ${m.aciklama}`, m.dayanak])))}
<p>Bu belge hukuki görüş değildir. Uygunluk değerlendirmesi ve CE işareti üreticinin sorumluluğundadır. TEST onaylı kılavuz üretici onayı sayılmaz.</p>
</body>
</html>
`;
}
