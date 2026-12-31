"use client";
// Sahip: A. Onay başka yoldan alındıysa kanıt alanları (sihirbaz 7. adım, çeviri, yalnız 3D). Kural sunucuda: src/lib/onay-kaniti.ts
import { KANIT_YOLLARI } from "@/lib/onay-kaniti";
import { MUREKKEP } from "../../_panel/stil";
import { Alan, GIRDI, alanAria } from "./alanlar";

/** Üretici bu içeriği reddetti: onay formunun yerine neden. */
export function PanelKapali({ engel }: { engel: string }) {
  return (
    <section aria-label="Panelden yayın kapalı">
      <h2 className={`text-lg font-semibold ${MUREKKEP}`}>Onay buradan kaydedilemez</h2>
      <p className={`mt-1 text-[15px] break-words ${MUREKKEP}`}>{engel}</p>
    </section>
  );
}

export function KanitAlanlari({ hatalar }: { hatalar: Record<string, string> }) {
  return (
    <>
      <Alan ad="kanitYolu" etiket="Onay nasıl verildi" hata={hatalar.kanitYolu}>
        <select {...alanAria("kanitYolu", hatalar.kanitYolu)} defaultValue="" className={GIRDI}>
          <option value="" disabled>
            Seçin
          </option>
          {KANIT_YOLLARI.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </Alan>
      <Alan ad="kanitTarihi" etiket="Onay tarihi" hata={hatalar.kanitTarihi}>
        <input {...alanAria("kanitTarihi", hatalar.kanitTarihi)} type="date" className={GIRDI} />
      </Alan>
      <Alan
        ad="kanit"
        etiket="Kanıt"
        ipucu="Neyin onaylandığı ve kanıtın nerede durduğu: e-postanın saati ve konusu, imzalı belgenin yeri. Uyum dosyasında görünür."
        hata={hatalar.kanit}
      >
        <textarea {...alanAria("kanit", hatalar.kanit, true)} rows={3} maxLength={500} className={GIRDI} />
      </Alan>
    </>
  );
}
