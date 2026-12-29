"use client";
// Sahip: A. Seri numarası ekranının formları: toplu giriş (Excel'den yapıştırılır), arama, yanlış kaydı silme.
import { startTransition, useActionState, useId, useState } from "react";
import { seriAnahtari, type Makine } from "@/modules/seri/seri";
import { ANA_DUGME, GIRDI, IKINCIL_DUGME } from "../../../../kurulum/_bilesen/alanlar";
import { AYRAC, CIZGI, MUREKKEP, ODAK, SOLUK } from "../../../../_panel/stil";
import { seriKaydet, seriSil, type SeriDurumu } from "./eylemler";

const BOS: SeriDurumu = { adim: "bos" };
const HATA = "text-[#b3261e] dark:text-[#f2b8b5]";
const GOSTERILEN = 200;

function Mesaj({ d }: { d: SeriDurumu }) {
  if (d.adim === "bos") return null;
  if (d.adim === "tamam")
    return (
      <p role="status" className={`text-sm ${SOLUK}`}>
        {d.metin}
      </p>
    );
  return (
    <ul role="alert" className={`text-sm ${HATA}`}>
      {d.nedenler.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
}

export function SeriFormu({ firma, urun, kilavuzlar, bugun, liste }: { firma: string; urun: string; kilavuzlar: { id: string; ad: string }[]; bugun: string; liste?: string }) {
  const [seriler, setSeriler] = useState(liste ?? "");
  const [durum, kaydet, bekliyor] = useActionState(async (onceki: SeriDurumu, fd: FormData) => {
    const s = await seriKaydet(onceki, fd);
    // Kaydedilince liste boşalır; hatada yazılan kalır.
    if (s.adim === "tamam") setSeriler("");
    return s;
  }, BOS);
  const id = useId();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => kaydet(fd));
      }}
      className="mt-3 flex max-w-xl flex-col gap-3"
      aria-busy={bekliyor}
    >
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}k`} className="text-sm font-medium">
            Verilen kılavuz
          </label>
          <select id={`${id}k`} name="kilavuz" className={`${GIRDI} mt-1`}>
            {kilavuzlar.map((k) => (
              <option key={k.id} value={k.id}>
                {k.ad}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}t`} className="text-sm font-medium">
            Teslim tarihi
          </label>
          <input id={`${id}t`} name="tarih" type="date" required defaultValue={bugun} max={bugun} className={`${GIRDI} mt-1`} />
        </div>
      </div>
      {!liste && (
        <div>
          <label htmlFor={`${id}m`} className="text-sm font-medium">
            Müşteri firma (isteğe bağlı; kişi adı yazmayın)
          </label>
          <input id={`${id}m`} name="musteri" maxLength={120} autoComplete="off" className={`${GIRDI} mt-1`} />
        </div>
      )}
      <div>
        <label htmlFor={`${id}s`} className="text-sm font-medium">
          Seri numaraları
        </label>
        <p id={`${id}a`} className={`text-sm ${SOLUK}`}>
          Her satıra bir makine. Excel&apos;den iki sütun yapıştırılabilir: seri no ve müşteri firma.
        </p>
        <textarea
          id={`${id}s`}
          name="seriler"
          aria-describedby={`${id}a`}
          required
          rows={6}
          value={seriler}
          onChange={(e) => setSeriler(e.target.value)}
          autoCapitalize="none"
          spellCheck={false}
          className={`${GIRDI} mt-1 font-mono`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          {bekliyor ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <Mesaj d={durum} />
      </div>
    </form>
  );
}

function Sil({ firma, urun, id, ad }: { firma: string; urun: string; id: string; ad: string }) {
  const [durum, sil, bekliyor] = useActionState(seriSil, BOS);
  return (
    <form action={sil} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={bekliyor} aria-label={`${ad} kaydını sil`} className={`${IKINCIL_DUGME} border`}>
        {bekliyor ? "Siliniyor…" : `${ad} kaydını sil`}
      </button>
      <Mesaj d={durum} />
    </form>
  );
}

export function MakineListesi({ firma, urun, makineler }: { firma: string; urun: string; makineler: Makine[] }) {
  const [ara, setAra] = useState("");
  const id = useId();
  if (makineler.length === 0) return <p className={`mt-2 text-sm ${SOLUK}`}>Henüz makine kaydı yok.</p>;
  const a = seriAnahtari(ara.trim());
  const kucuk = ara.trim().toLocaleLowerCase("tr");
  const bulunan = a ? makineler.filter((m) => seriAnahtari(m.seri).includes(a) || (m.musteri ?? "").toLocaleLowerCase("tr").includes(kucuk)) : makineler;
  return (
    <div className="mt-2">
      <label htmlFor={id} className="text-sm font-medium">
        Seri no ya da müşteri ara
      </label>
      <input id={id} type="search" value={ara} onChange={(e) => setAra(e.target.value)} autoComplete="off" className={`${GIRDI} mt-1 max-w-sm`} />
      <p role="status" className={`mt-2 text-sm ${SOLUK}`}>
        {a && `${bulunan.length} makine bulundu. `}
        {bulunan.length > GOSTERILEN && `İlk ${GOSTERILEN} makine gösteriliyor; kalanı aramayla ya da indirilen listede.`}
      </p>
      <ul className={`mt-2 divide-y border-y ${AYRAC} ${CIZGI}`} data-testid="makineler">
        {bulunan.slice(0, GOSTERILEN).map((m) => (
          <li key={m.seri} className="py-3">
            <p className={`flex flex-wrap items-baseline gap-x-3 text-[15px] ${MUREKKEP}`}>
              <span className="font-mono font-medium break-all">{m.seri}</span>
              {m.musteri && <span className="min-w-0 break-words">{m.musteri}</span>}
              {m.eksikDiller.length > 0 && <span className={`text-sm ${HATA}`}>Güncel revizyonu almadı: {m.eksikDiller.map((d) => d.toUpperCase()).join(", ")}</span>}
            </p>
            <ul className={`mt-1 text-sm ${SOLUK}`}>
              {m.belgeler.map((b) => (
                <li key={b.id}>
                  {b.tarih} · {b.dil.toUpperCase()} · {b.revizyon}
                </li>
              ))}
            </ul>
            <details>
              <summary className={`flex min-h-11 cursor-pointer items-center text-sm ${SOLUK} ${ODAK}`}>Yanlış kaydı sil</summary>
              <div className="flex flex-col gap-2">
                {m.belgeler.map((b) => (
                  <Sil key={b.id} firma={firma} urun={urun} id={b.id} ad={`${m.seri} · ${b.dil.toUpperCase()} ${b.revizyon}`} />
                ))}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
