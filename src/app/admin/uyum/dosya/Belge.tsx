// Sahip: A. Uyum dosyası belgesi: panel ve müşteri sayfası aynı belgeyi gösterir. `kok`: QR'ların taşıdığı adres (müşteri alan adı ya da site).
import { onayKaniti } from "@/lib/onay-kaniti";
import { CIZGI, SOLUK } from "@/app/admin/_panel/stil";
import { bugunTr } from "@/lib/tarih";
import { uyumDenetle, type UyumDurumu, type UyumGirdisi, type UyumKilavuzu } from "@/lib/uyum/denetim";
import { dilAdi } from "@/lib/uyum/diller";

const YAZI: Record<UyumDurumu, string> = { tamam: "Tamam", uyari: "Gözden geçir", eksik: "Eksik" };
const SIMGE: Record<UyumDurumu, string> = { tamam: "✓", uyari: "!", eksik: "✗" };
const DURUM: Record<UyumKilavuzu["durum"], string> = { published: "yayında", draft: "hazırlanıyor", superseded: "önceki revizyon" };
const tarih = (iso: string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(new Date(iso));

export function UyumBelgesi({ g, kok }: { g: UyumGirdisi; kok: string | null }) {
  const s = uyumDenetle(g);
  const yayinda = g.kilavuzlar.filter((k) => k.durum === "published");
  const kapanacak = s.maddeler.filter((m) => m.durum !== "tamam");
  const adres = `${kok ?? ""}/p/${g.urun.slug}`;

  return (
    <article className="flex flex-col gap-5 print:gap-3 print:text-[11px]" aria-labelledby="dosya-baslik" data-testid="uyum-dosyasi">
      <header className={`border-b ${CIZGI} pb-3`}>
        <p className={`text-xs tracking-wide uppercase ${SOLUK}`}>Uyum dosyası · 2023/1230 dijital kullanım kılavuzu</p>
        <h1 id="dosya-baslik" className="mt-1 text-2xl font-semibold print:text-xl">
          {g.firma.ad} · {g.urun.ad} {g.urun.model}
        </h1>
        <p className={`mt-1 text-sm ${SOLUK}`}>
          Denetim tarihi: {bugunTr()} · Genel durum: <strong data-testid="dosya-genel">{YAZI[s.genel]}</strong> ({s.sayim.tamam} tamam,{" "}
          {s.sayim.uyari} gözden geçir, {s.sayim.eksik} eksik)
        </p>
      </header>

      <section aria-label="Ürün kimliği">
        <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-1 text-sm print:text-[11px]">
          <dt className={SOLUK}>Ürün</dt>
          <dd>
            {g.urun.ad} {g.urun.model}
          </dd>
          <dt className={SOLUK}>Seri aralığı</dt>
          <dd>{g.urun.seriAraligi ?? "tanımlı değil"}</dd>
          <dt className={SOLUK}>Kalıcı QR adresi</dt>
          <dd className="break-all">{adres}</dd>
          <dt className={SOLUK}>Yayındaki kılavuz</dt>
          <dd>
            {yayinda.length > 0
              ? yayinda.map((k) => `${dilAdi(String(k.dil))} · ${k.revizyon}${k.onaylayan ? ` · onay: ${k.onaylayan}` : ""}`).join("; ")
              : "yok"}
          </dd>
          <dt className={SOLUK}>Hedef pazar dilleri</dt>
          <dd>{g.hedefDiller && g.hedefDiller.length > 0 ? g.hedefDiller.map(dilAdi).join(", ") : "tanımlı değil"}</dd>
        </dl>
      </section>

      <section aria-label="Maddeler">
        <h2 className="text-base font-semibold print:text-[12px]">Madde madde durum</h2>
        <table className="mt-2 w-full border-collapse text-left text-sm print:text-[10.5px]">
          <thead>
            <tr className={`border-b ${CIZGI}`}>
              <th className="w-24 py-1 pr-2 font-medium">Durum</th>
              <th className="py-1 pr-2 font-medium">Şart ve kanıt</th>
              <th className="hidden w-40 py-1 font-medium sm:table-cell print:table-cell">Dayanak</th>
            </tr>
          </thead>
          <tbody>
            {s.maddeler.map((m) => (
              <tr key={m.kod} className={`border-b ${CIZGI} align-top print:break-inside-avoid`} data-durum={m.durum}>
                <td className="py-1.5 pr-2 whitespace-nowrap">
                  <span aria-hidden>{SIMGE[m.durum]} </span>
                  {YAZI[m.durum]}
                </td>
                <td className="py-1.5 pr-2">
                  <span className="font-medium">{m.baslik}.</span> <span className={SOLUK}>{m.aciklama}</span>
                </td>
                <td className={`hidden py-1.5 text-xs sm:table-cell print:table-cell ${SOLUK}`}>{m.dayanak}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-label="Kılavuz revizyonları" className="print:break-inside-avoid">
        <h2 className="text-base font-semibold print:text-[12px]">Kılavuz revizyonları ve onaylar</h2>
        <ul className="mt-1 flex flex-col gap-1 text-sm print:text-[10.5px]" data-testid="dosya-revizyonlar">
          {g.kilavuzlar.map((k) => (
            <li key={`${k.dil}-${k.revizyon}`} className="break-words">
              <span className="font-medium">
                {dilAdi(String(k.dil))} · {k.revizyon}
              </span>{" "}
              · {DURUM[k.durum]}
              {k.onaylayan && (
                <span className={SOLUK}>
                  {" "}
                  · onaylayan: {k.onaylayan}
                  {k.onayZamani ? `, ${tarih(k.onayZamani)}` : ""} · {onayKaniti({ not: k.onayNotu, baglanti: k.onayBaglantisi === true }) ?? "Kanıt kayıtlı değil"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Üreticinin tamamlayacakları" className="print:break-inside-avoid">
        <h2 className="text-base font-semibold print:text-[12px]">Üreticinin tamamlaması gerekenler</h2>
        {kapanacak.length === 0 ? (
          <p className="mt-1 text-sm">Açık madde yok.</p>
        ) : (
          <ol className="mt-1 list-decimal pl-5 text-sm print:text-[10.5px]" data-testid="dosya-yapilacak">
            {kapanacak.map((m) => (
              <li key={m.kod}>
                {m.baslik}: {m.aciklama}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-label="İmza" className="mt-2 grid grid-cols-2 gap-6 text-sm print:break-inside-avoid print:text-[10.5px]">
        <div>
          <p className={SOLUK}>Üretici adına inceleyen (ad, unvan)</p>
          <div className={`mt-8 border-b ${CIZGI}`} />
          <p className={`mt-1 text-xs ${SOLUK}`}>İmza / tarih</p>
        </div>
        <div>
          <p className={SOLUK}>Hazırlayan</p>
          <div className={`mt-8 border-b ${CIZGI}`} />
          <p className={`mt-1 text-xs ${SOLUK}`}>İmza / tarih</p>
        </div>
      </section>

      <p className={`text-xs ${SOLUK}`}>
        Bu belge hukuki görüş değildir. Sistemin kendi tarafında karşıladığı şartları ve üreticinin tamamlaması gerekenleri
        gösterir; uygunluk değerlendirmesi ve CE işareti üreticinin sorumluluğundadır. TEST onaylı kılavuz üretici onayı
        sayılmaz.
      </p>
    </article>
  );
}
