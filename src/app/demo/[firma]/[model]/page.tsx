// Sahip: B. Satış demosu: /demo/<firma>/<model>. Kalıcı QR adresi DEĞİLDİR; ürünün gerçek sayfası /p/<slug>.
// Ekran ürün sayfasıyla aynıdır (UrunEkrani); 3D örnek katalogdan, asistan demo kılavuzundan.
import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { TEMA, YUZEY } from "@/app/_tema/tema";
import { sekmeAdi, UrunEkrani, UrunIskeleti } from "@/app/p/_components/UrunEkrani";
import { getDemoPage } from "@/lib/data";
import { demoKilavuzu } from "@/lib/demo-kilavuz";
import { sayfaDiliSec } from "@/lib/i18n";
import { ORNEK_SLUG } from "@/lib/ornek-demo";
import type { SayfaDili } from "@/lib/types";
import { ornekModel } from "@/modules/viewer3d/katalog";

// Skill kuralı: demo, firmanın resmi kılavuzu değildir; sayfada açıkça yazar.
const DEMO_NOTU: Record<SayfaDili, string> = {
  tr: "Bu bir tanıtım demosudur, firmanın resmi kılavuzu değildir.",
  en: "This is a demonstration, not the manufacturer's official manual.",
  de: "Dies ist eine Demo, nicht die offizielle Betriebsanleitung des Herstellers.",
  fr: "Ceci est une démonstration, pas la notice officielle du fabricant.",
  it: "Questa è una dimostrazione, non il manuale ufficiale del fabbricante.",
  es: "Esto es una demostración, no el manual oficial del fabricante.",
  ar: "هذا عرض توضيحي وليس الدليل الرسمي للشركة المصنّعة.",
};

// Örnek kılavuzda (musteriler/ornek-makine/pk-200) cevabı olan sorular.
const ORNEK_SORULAR: Record<SayfaDili, string[]> = {
  tr: ["E-12 hatası ne demek?", "Basınç sensörünü nasıl değiştiririm?", "Makineyi her gün nasıl temizlemeliyim?"],
  en: ["What does error E-12 mean?", "How do I replace the pressure sensor?", "How do I clean the machine every day?"],
  de: ["Was bedeutet Fehler E-12?", "Wie wechsle ich den Drucksensor?", "Wie reinige ich die Maschine täglich?"],
  fr: ["Que signifie l’erreur E-12 ?", "Comment remplacer le capteur de pression ?", "Comment nettoyer la machine chaque jour ?"],
  it: ["Che cosa significa l’errore E-12?", "Come si sostituisce il sensore di pressione?", "Come si pulisce la macchina ogni giorno?"],
  es: ["¿Qué significa el error E-12?", "¿Cómo se cambia el sensor de presión?", "¿Cómo se limpia la máquina cada día?"],
  ar: ["ماذا يعني الخطأ E-12؟", "كيف أستبدل مستشعر الضغط؟", "كيف أنظف الآلة يوميًا؟"],
};

export const metadata = { robots: { index: false, follow: false } };

export default function DemoPage(props: PageProps<"/demo/[firma]/[model]">) {
  return (
    <main className={TEMA}>
      <div className={YUZEY}>
        <Suspense fallback={<UrunIskeleti />}>
          <DemoContent params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function DemoContent({ params, searchParams }: Pick<PageProps<"/demo/[firma]/[model]">, "params" | "searchParams">) {
  const [{ firma, model: slug }, q, h] = await Promise.all([params, searchParams, headers()]);
  const { dil, elle } = sayfaDiliSec(q.dil, h.get("accept-language"));

  const sayfa = await getDemoPage(slug);
  if (!sayfa || sayfa.product.companySlug !== firma) notFound();
  const { product, company } = sayfa;
  // 3D isteğe bağlı (skill: 3D model yoksa gizle). Ürün adı ve servis kanalı gerçek kayıttan, model ve parçalar örnek katalogdan.
  const ornek = ornekModel(product.slug, dil);
  const model3d = ornek && {
    ...ornek,
    urun: { name: product.name, model: product.model },
    iletisim: company ? { whatsapp: company.serviceWhatsapp, email: company.serviceEmail } : null,
  };

  return (
    <UrunEkrani
      product={product}
      company={company}
      dil={dil}
      dilElle={elle}
      sekme={sekmeAdi(q.sekme) ?? "kilavuz"}
      model={model3d}
      demo={{
        not: DEMO_NOTU[dil],
        kilavuz: await demoKilavuzu(product.slug, dil),
        ornekSorular: product.slug === ORNEK_SLUG ? ORNEK_SORULAR[dil] : undefined,
      }}
    />
  );
}
