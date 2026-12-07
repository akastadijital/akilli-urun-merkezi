// Sahip: B. Gelişim ekranının küçük etiketleri (sunucu ve istemci bileşenlerinde kullanılır; kanca yok).
import type { PrSatiri } from "@/modules/gelisim/github";

const KULVAR: Record<PrSatiri["kulvar"], { metin: string; sinif: string }> = {
  A: { metin: "Kulvar A", sinif: "border-[#2f5d8a] text-[#2f5d8a] dark:border-[#7fa7cf] dark:text-[#9dbcdc]" },
  B: { metin: "Kulvar B", sinif: "border-[#2d7d6f] text-[#2d7d6f] dark:border-[#6fbcae] dark:text-[#8fd0c4]" },
  ortak: { metin: "Ortak", sinif: "border-[#8a99a7] text-[#5c6b79] dark:text-[#a9b6c2]" },
};

export function KulvarEtiketi({ kulvar }: { kulvar: PrSatiri["kulvar"] }) {
  const k = KULVAR[kulvar];
  return <span className={`rounded-[3px] border px-1.5 leading-5 ${k.sinif}`}>{k.metin}</span>;
}

// Renk tek başına anlam taşımaz: her durumun metni de var.
const CI: Record<PrSatiri["ci"], { metin: string; nokta: string }> = {
  basarili: { metin: "Testler geçti", nokta: "bg-[#2e7d32]" },
  basarisiz: { metin: "Testler kırık", nokta: "bg-[#b3261e]" },
  suruyor: { metin: "Testler sürüyor", nokta: "bg-[#f0b429]" },
  yok: { metin: "Test sonucu yok", nokta: "bg-[#b5c0ca] dark:bg-[#4a5866]" },
};

export function CiEtiketi({ ci }: { ci: PrSatiri["ci"] }) {
  const c = CI[ci];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className={`size-2.5 rounded-[2px] ${c.nokta}`} />
      {c.metin}
    </span>
  );
}
