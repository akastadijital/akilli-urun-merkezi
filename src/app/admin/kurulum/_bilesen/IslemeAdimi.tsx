"use client";
// Sahip: B. Sihirbaz adım 4 (ürün başına): /kilavuz-isle paketini yükle, denetle, sihirbazla karşılaştır, taslak
// olarak aktar. Seçilen dosya tarayıcıda da denetlenir (anında geri bildirim); asıl denetim sunucuda yeniden yapılır.
import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { denetle } from "@/lib/manual/paket";
import { paketUyumu } from "@/modules/kurulum/paket-uyum";
import type { KurulumVeri, UrunTaslagi } from "@/modules/kurulum/taslak";
import { Uyari } from "../../_panel/Parcalar";
import { ACIKLAMA, BAGLANTI, H2, MUREKKEP, SOLUK, YUZEY } from "../../_panel/stil";
import { paketAktar, pdfdenIsle } from "../eylemler";
import { ANA_DUGME, Alan, DOSYA, Dugmeler, GenelHata, alanAria, useFormGonder } from "./alanlar";

const PAKET_SINIRI = 20 * 1024 * 1024;

interface Onizleme {
  hatalar: string[];
  uyum: string[];
  uyarilar: string[];
}

const HATA_KUTUSU =
  "rounded-lg border-l-[3px] border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-sm text-[#5c1410] dark:bg-[#2a1614] dark:text-[#f2b8b5]";

function Maddeler({ liste }: { liste: string[] }) {
  return (
    <ul className="mt-1 list-disc space-y-1 pl-5 break-words">
      {liste.map((m, i) => (
        <li key={i}>{m}</li>
      ))}
    </ul>
  );
}

export function IslemeAdimi({
  firma,
  urun,
  guncelleme,
  geri,
  kontrol,
}: {
  firma: KurulumVeri["firma"];
  urun: UrunTaslagi;
  guncelleme: string;
  geri: string;
  /** Ürün daha önce aktarıldıysa 5. adımın adresi. */
  kontrol?: string;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(paketAktar);
  const otomatik = useFormGonder(pdfdenIsle);
  const [onizleme, setOnizleme] = useState<Onizleme | null>(null);
  const dil = urun.kilavuz?.dil ?? "tr";

  async function dosyaSecildi(e: ChangeEvent<HTMLInputElement>) {
    const d = e.target.files?.[0];
    if (!d) return setOnizleme(null);
    if (d.size > PAKET_SINIRI) return setOnizleme({ hatalar: ["Paket en çok 20 MB olabilir."], uyum: [], uyarilar: [] });
    let girdi: unknown;
    try {
      girdi = JSON.parse(await d.text());
    } catch {
      return setOnizleme({ hatalar: ["Paket okunamadı: geçerli bir JSON değil."], uyum: [], uyarilar: [] });
    }
    const den = denetle(girdi);
    setOnizleme({
      hatalar: den.hatalar,
      uyum: den.paket ? paketUyumu(den.paket, firma, urun) : [],
      uyarilar: den.uyarilar,
    });
  }

  const engel = !onizleme || onizleme.hatalar.length > 0 || onizleme.uyum.length > 0;
  const uyarilar = onizleme?.uyarilar ?? durum.uyarilar ?? otomatik.durum.uyarilar ?? [];
  const pdfVar = !!urun.kilavuz?.pdf;

  return (
    <div className="mt-8 flex max-w-xl flex-col gap-6">
      <section aria-label="PDF'ten otomatik işle" className={`rounded-xl px-6 py-5 ${YUZEY}`}>
        <h2 className={H2}>PDF&apos;ten otomatik işle</h2>
        <p className={`mt-2 text-[15px] leading-relaxed ${MUREKKEP}`}>
          3. adımda yüklenen PDF bölümlere ayrılır, riskli bölümler işaretlenir, hata kodları çıkarılır ve kılavuz
          taslak olarak aktarılır. Anahtar gerekmez, yaklaşık bir dakika sürer.
        </p>
        <p className={`mt-2 text-sm ${SOLUK}`}>
          Çeviri ve 3D parça etiketi yapılmaz; kılavuza hiçbir bilgi eklenmez. Taranmış (resim) PDF&apos;in metni önce 3. adımda tanınır.
          Sonuç 5. adımda üreticiyle birlikte kontrol edilir. Daha ayrıntılı işleme için aşağıdaki Claude Code yolunu
          kullanın.
        </p>
        <form onSubmit={otomatik.onSubmit} noValidate className="mt-4 flex flex-col gap-4">
          <input type="hidden" name="firma" value={firma.slug} />
          <input type="hidden" name="urun" value={urun.slug} />
          <input type="hidden" name="guncelleme" value={guncelleme} />
          <GenelHata durum={otomatik.durum} />
          {!pdfVar && (
            <p className={`text-sm ${SOLUK}`}>Bu ürün için 3. adımda PDF yüklenmemiş; otomatik işleme kullanılamaz.</p>
          )}
          <div>
            <button type="submit" disabled={otomatik.bekliyor || !pdfVar} className={ANA_DUGME}>
              {otomatik.bekliyor ? "İşleniyor…" : "PDF'i işle ve taslak olarak aktar"}
            </button>
          </div>
        </form>
      </section>

      <section aria-label="Yönerge" className={`rounded-xl px-6 py-5 ${YUZEY}`}>
        <h2 className={H2}>Ya da Claude Code ile işleyin</h2>
        <ol className={`mt-2 list-decimal space-y-1 pl-5 text-[15px] leading-relaxed ${MUREKKEP}`}>
          <li>
            Claude Code&apos;da <code className="font-mono text-sm">/kilavuz-isle</code> çalıştırın (3. adımdaki PDF ile).
          </li>
          <li>
            Çıkan <code className="font-mono text-sm break-all">paket.{dil}.json</code> dosyasını buraya bırakın.
          </li>
        </ol>
        <p className={`mt-2 text-sm ${SOLUK}`}>
          Paket denetlenir; firma, ürün, dil ve revizyon önceki adımlarla uyuşmalı. Hata varsa aktarılmaz.
        </p>
      </section>

      {urun.kilitli && (
        <p className={`text-sm ${SOLUK}`}>
          Bu ürünün paketi aktarıldı. Aynı revizyonun düzeltilmiş paketini yüklerseniz taslak içerik yenilenir ve
          kontrol baştan yapılır.{" "}
          {kontrol && (
            <Link href={kontrol} className={`${BAGLANTI} underline`}>
              Kontrole geç
            </Link>
          )}
        </p>
      )}

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <input type="hidden" name="firma" value={firma.slug} />
        <input type="hidden" name="urun" value={urun.slug} />
        <input type="hidden" name="guncelleme" value={guncelleme} />
        <GenelHata durum={durum} />

        <Alan ad="paket" etiket="Kılavuz paketi (JSON)" ipucu="En çok 20 MB." hata={durum.hatalar.paket}>
          <input
            {...alanAria("paket", durum.hatalar.paket, true)}
            type="file"
            accept="application/json,.json"
            onChange={dosyaSecildi}
            className={DOSYA}
          />
        </Alan>

        {onizleme && onizleme.hatalar.length > 0 && (
          <div role="alert" className={HATA_KUTUSU}>
            <p className="font-semibold">Paket denetimden geçmedi; aktarılamaz.</p>
            <Maddeler liste={onizleme.hatalar} />
          </div>
        )}
        {onizleme && onizleme.uyum.length > 0 && (
          <div role="alert" className={HATA_KUTUSU}>
            <p className="font-semibold">Paket bu ürünle uyuşmuyor; aktarılamaz.</p>
            <Maddeler liste={onizleme.uyum} />
          </div>
        )}
        {uyarilar.length > 0 && (
          <Uyari baslik={`Uyarılar (${uyarilar.length}): aktarımı durdurmaz, 5. adımda üreticiye sorulacak.`}>
            <Maddeler liste={uyarilar} />
          </Uyari>
        )}
        {onizleme && !engel && (
          <p className={`text-sm ${MUREKKEP}`}>Paket denetimden geçti ve bu ürünle uyuşuyor.</p>
        )}

        <Uyari baslik="Kalıcı adresler">
          Bu adımdan sonra /c/{firma.slug} ve /p/{urun.slug} değiştirilemez (QR bu adreslere basılır).
        </Uyari>
        <p className={ACIKLAMA}>Kılavuz taslak olarak girer; üretici onayı olmadan yayınlanmaz.</p>

        <Dugmeler
          geri={geri}
          bekliyor={bekliyor}
          kapali={engel}
          etiket="Taslak olarak aktar"
          bekleyenEtiket="Aktarılıyor…"
        />
      </form>
    </div>
  );
}
