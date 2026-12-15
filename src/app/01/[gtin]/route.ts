// GS1 Digital Link çözücü: /01/<GTIN> → /p/<slug>. Barkod/QR okuyucuları (kasa, depo, ERP) GTIN adresini çözer.
import { gs1Coz } from "@/lib/gs1/coz";

export async function GET(istek: Request, ctx: { params: Promise<{ gtin: string }> }) {
  const { gtin } = await ctx.params;
  return gs1Coz(istek, gtin);
}
