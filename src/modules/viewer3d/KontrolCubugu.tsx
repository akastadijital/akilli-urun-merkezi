"use client";
// Sahnenin altındaki tek kontrol çubuğu: hazır açılar, sıfırla, ölçüler, tam ekran.
import type { SayfaDili } from "../../lib/types";
import { KONTROL_METNI } from "./kontrol-metni";
import type { Aci } from "./olcu";

const YOL = {
  sifirla: "M4 4v5h5M4.6 14a8 8 0 1 0 1.2-7.4L4 9",
  olcu: "M3 15 15 3l6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2",
  buyut: "M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6",
  kapat: "M5 5l14 14M19 5 5 19",
} as const;

function Simge({ ad }: { ad: keyof typeof YOL }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={YOL[ad]} />
    </svg>
  );
}

const DUGME =
  "flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-md px-1 text-center text-xs leading-tight font-medium text-white/85 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-bright disabled:opacity-45 aria-pressed:bg-white aria-pressed:text-fg motion-reduce:transition-none";

export function KontrolCubugu({
  dil,
  hazir,
  aci,
  olcu,
  tam,
  sifirlaAdi,
  onAci,
  onSifirla,
  onOlcu,
  onTam,
}: {
  dil: SayfaDili;
  /** Model yüklenene kadar düğmeler durur ama çalışmaz: çubuk sonradan çıkıp sayfayı kaydırmasın. */
  hazir: boolean;
  aci: Aci | null;
  olcu: boolean;
  tam: boolean;
  sifirlaAdi: string;
  onAci: (a: Aci) => void;
  onSifirla: () => void;
  onOlcu: () => void;
  onTam: () => void;
}) {
  const t = KONTROL_METNI[dil];
  return (
    <div role="group" aria-label={t.cubuk} data-testid="3d-kontrol" className="mt-2 rounded-lg border border-ink-line bg-ink-card p-1 sm:flex sm:gap-1">
      <div className="grid grid-cols-4 gap-1 sm:flex-1">
        {(["izo", "on", "yan", "ust"] as const).map((a) => (
          <button key={a} type="button" disabled={!hazir} aria-pressed={hazir && aci === a} onClick={() => onAci(a)} className={DUGME}>
            {t[a]}
          </button>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-3 gap-1 border-t border-ink-line pt-1 sm:mt-0 sm:flex-[1.35] sm:border-s sm:border-t-0 sm:ps-1 sm:pt-0">
        <button type="button" data-testid="3d-sifirla" disabled={!hazir} aria-label={sifirlaAdi} onClick={onSifirla} className={DUGME}>
          <Simge ad="sifirla" />
          {t.sifirla}
        </button>
        <button type="button" data-testid="3d-olcu" disabled={!hazir} aria-pressed={olcu} onClick={onOlcu} className={DUGME}>
          <Simge ad="olcu" />
          {t.olculer}
        </button>
        <button type="button" data-testid="3d-tam-ekran" disabled={!hazir && !tam} aria-label={tam ? t.tamEkranKapat : t.tamEkran} onClick={onTam} className={DUGME}>
          <Simge ad={tam ? "kapat" : "buyut"} />
          {tam ? t.kapat : t.tamEkran}
        </button>
      </div>
    </div>
  );
}
