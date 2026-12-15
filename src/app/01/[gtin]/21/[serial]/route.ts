// GS1 Digital Link, seri numaralı biçim: /01/<GTIN>/21/<seri> → /p/<slug>. Seri şimdilik yalnızca doğrulanır.
import { gs1Coz } from "@/lib/gs1/coz";

export async function GET(istek: Request, ctx: { params: Promise<{ gtin: string; serial: string }> }) {
  const { gtin, serial } = await ctx.params;
  return gs1Coz(istek, gtin, serial);
}
