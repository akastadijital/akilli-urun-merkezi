// Sayılacak plaka. Sunucu bileşeni de çağırır; gönderme bilesen/Olcum.tsx'te.
import type { TasDili, TasFirmasi } from "./tip";

/** Örnek firma ölçülmez: null. */
export type OlcumHedefi = { firma: string; plaka: string; dil: TasDili } | null;
export const olcumHedefi = (f: Pick<TasFirmasi, "ornek" | "slug">, plaka: string, dil: TasDili): OlcumHedefi => (f.ornek ? null : { firma: f.slug, plaka, dil });
