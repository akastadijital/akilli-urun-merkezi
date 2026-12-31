"use client";
// Onaydan önce modelin yönü ve ölçüsü: önden, yandan, üstten sabit görünüm ve En × Boy × Yükseklik. Yazılım modelin hangi yüzünün
// ön olduğunu ve gerçek ölçüsünü bilemez; onaylayan gerçek makineyle karşılaştırır.
import { useEffect, useRef, useState } from "react";
import { ACILAR, olcuMetni } from "./olcu";

type Mv = HTMLElement & { getDimensions(): { x: number; y: number; z: number } };
const GORUNUMLER = [["on", "Ön"], ["yan", "Yan"], ["ust", "Üst"]] as const;

export function UcGorunum({ adres }: { adres: string }) {
  const kok = useRef<HTMLDivElement>(null);
  const [hazir, setHazir] = useState(false);
  const [olcu, setOlcu] = useState<string | null>(null);
  const [hata, setHata] = useState(false);

  useEffect(() => {
    let iptal = false;
    import("@google/model-viewer").then(() => !iptal && setHazir(true)).catch(() => !iptal && setHata(true));
    return () => {
      iptal = true;
    };
  }, []);

  useEffect(() => {
    const el = kok.current?.querySelector<Mv>("model-viewer");
    if (!hazir || !el) return;
    const oku = () => {
      const m = olcuMetni({ boyut: el.getDimensions(), merkez: { x: 0, y: 0, z: 0 } }, "tr");
      setOlcu(`${m.en} × ${m.derinlik} × ${m.yukseklik}`);
    };
    const bozuk = () => setHata(true);
    el.addEventListener("load", oku);
    el.addEventListener("error", bozuk);
    return () => {
      el.removeEventListener("load", oku);
      el.removeEventListener("error", bozuk);
    };
  }, [hazir]);

  return (
    <div ref={kok}>
      <p className="text-sm font-medium" data-testid="3d-onay-olcu">
        En × Boy × Yükseklik: {hata ? "model yüklenemedi" : (olcu ?? "ölçülüyor…")}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {GORUNUMLER.map(([aci, ad]) => (
          <figure key={aci} className="min-w-0">
            <div className="aspect-square overflow-hidden rounded-md bg-[#e8eaee]">
              {hazir && <model-viewer src={adres} alt={`${ad} görünüm`} camera-orbit={ACILAR[aci]} interaction-prompt="none" style={{ width: "100%", height: "100%" }} />}
            </div>
            <figcaption className="mt-1 text-center text-xs">{ad}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
