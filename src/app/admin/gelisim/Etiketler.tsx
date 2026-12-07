// Sahip: B. Gelişim ekranının küçük, sessiz etiketleri (sunucu ve istemci bileşenlerinde kullanılır; kanca yok).
// Renk tek başına anlam taşımaz: her etiketin metni var; renk yalnızca küçük nokta.
import type { PrSatiri } from "@/modules/gelisim/github";
import { CIP } from "../_panel/stil";

const KULVAR: Record<PrSatiri["kulvar"], { metin: string; nokta: string }> = {
  A: { metin: "Kulvar A", nokta: "bg-[#2b5a86] dark:bg-[#8db4dc]" },
  B: { metin: "Kulvar B", nokta: "bg-[#2d7d6f] dark:bg-[#6fbcae]" },
  ortak: { metin: "Ortak", nokta: "bg-[#9aa6b2] dark:bg-[#5a6672]" },
};

export function KulvarEtiketi({ kulvar }: { kulvar: PrSatiri["kulvar"] }) {
  const k = KULVAR[kulvar];
  return (
    <span className={CIP}>
      <span aria-hidden className={`size-1.5 rounded-full ${k.nokta}`} />
      {k.metin}
    </span>
  );
}

const CI: Record<PrSatiri["ci"], { metin: string; nokta: string }> = {
  basarili: { metin: "Testler geçti", nokta: "bg-[#2e7d32] dark:bg-[#6fbf73]" },
  basarisiz: { metin: "Testler kırık", nokta: "bg-[#b3261e] dark:bg-[#f08a80]" },
  suruyor: { metin: "Testler sürüyor", nokta: "bg-[#d99a00] dark:bg-[#f0c04a]" },
  yok: { metin: "Test sonucu yok", nokta: "bg-[#c3cbd3] dark:bg-[#4a5866]" },
};

export function CiEtiketi({ ci }: { ci: PrSatiri["ci"] }) {
  const c = CI[ci];
  return (
    <span className={CIP}>
      <span aria-hidden className={`size-1.5 rounded-full ${c.nokta}`} />
      {c.metin}
    </span>
  );
}
