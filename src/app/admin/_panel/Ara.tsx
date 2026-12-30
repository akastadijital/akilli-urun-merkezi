"use client";
// Sahip: A. Ctrl+K: firma, ürün ya da ekran bul. Ok tuşlarıyla gez, Enter ile aç, Esc ile kapat.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ara, type AramaOgesi } from "@/modules/isler/ara";
import { GRUPLAR } from "./ekranlar";
import { CIZGI, MUREKKEP, ODAK, SOLUK, ZEMIN } from "./stil";

const EKRANLAR: AramaOgesi[] = [...GRUPLAR.flatMap((g) => g.ekranlar.map((e) => ({ ad: e.ad, alt: "Ekran", href: e.href }))), { ad: "Yeni firma", alt: "Kurulum başlat", href: "/admin/kurulum/yeni" }];

export function Ara() {
  const kutu = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [soru, setSoru] = useState("");
  const [secili, setSecili] = useState(0);
  const [kayitlar, setKayitlar] = useState<AramaOgesi[]>([]);
  const [hata, setHata] = useState(false);
  const sonuc = ara([...kayitlar, ...EKRANLAR], soru);

  const ac = () => {
    if (kutu.current?.open) return;
    setSoru("");
    setSecili(0);
    kutu.current?.showModal();
    // Her açılışta taze: yeni kurulan firma da bulunur.
    fetch("/admin/ara")
      .then(async (r) => (r.ok ? ((await r.json()) as { ogeler: AramaOgesi[] }).ogeler : Promise.reject(new Error())))
      .then((o) => (setKayitlar(o), setHata(false)))
      .catch(() => setHata(true));
  };
  useEffect(() => {
    const tus = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ac();
      }
    };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, []);
  const git = (o: AramaOgesi | undefined) => {
    if (!o) return;
    kutu.current?.close();
    router.push(o.href);
  };

  return (
    <>
      <button type="button" onClick={ac} className={`flex min-h-11 items-center justify-between gap-4 rounded-md border px-3 text-sm lg:min-h-9 lg:w-full ${CIZGI} ${SOLUK} hover:bg-[#e9edf1] dark:hover:bg-[#212a33] ${ODAK}`}>
        Ara <kbd className="hidden font-sans text-xs lg:inline">Ctrl K</kbd>
      </button>
      <dialog
        ref={kutu}
        aria-label="Ara"
        onClick={(e) => e.target === e.currentTarget && kutu.current?.close()}
        className={`mx-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] rounded-xl border p-0 shadow-xl backdrop:bg-black/40 ${CIZGI} ${ZEMIN} ${MUREKKEP}`}
      >
        <input
          type="text"
          role="combobox"
          aria-label="Firma, ürün ya da ekran"
          aria-expanded="true"
          aria-controls="ara-sonuc"
          aria-activedescendant={sonuc[secili] ? `ara-${secili}` : undefined}
          placeholder="Firma, ürün ya da ekran"
          autoComplete="off"
          spellCheck={false}
          value={soru}
          onChange={(e) => (setSoru(e.target.value), setSecili(0))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              git(sonuc[secili]);
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const n = sonuc.length;
              if (n) setSecili((s) => (s + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
            }
          }}
          className={`w-full border-b bg-transparent px-5 py-4 text-base outline-none ${CIZGI}`}
        />
        <ul id="ara-sonuc" role="listbox" aria-label="Sonuçlar" className="max-h-[50vh] overflow-y-auto p-2">
          {sonuc.map((o, i) => (
            <li
              key={`${o.href}-${o.ad}`}
              id={`ara-${i}`}
              role="option"
              aria-selected={i === secili}
              onMouseEnter={() => setSecili(i)}
              onClick={() => git(o)}
              className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-4 rounded-md px-3 py-1.5 text-[15px] aria-selected:bg-[#e2e9f0] dark:aria-selected:bg-[#26303a]"
            >
              <span className="min-w-0 break-words">{o.ad}</span>
              <span className="text-xs text-[#4d5965] dark:text-[#b3bec9]">{o.alt}</span>
            </li>
          ))}
        </ul>
        <p role="status" className={`px-5 pb-4 text-sm empty:hidden ${SOLUK}`}>
          {hata ? "Firmalar okunamadı; yalnızca ekranlar aranıyor." : sonuc.length === 0 ? "Sonuç yok." : ""}
        </p>
      </dialog>
    </>
  );
}
