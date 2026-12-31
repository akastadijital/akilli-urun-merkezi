// Sahip: A. Talep kaydı: kullanıcı servis, yedek parça ya da basılı kopya mesajını göndermek için düğmeye bastı.
import { sinirliGovdeOku } from "@/lib/govde";
import { talepKaydet, talepOku } from "@/modules/talep/deposu";
import { talepIzni } from "@/modules/talep/sinir";

const bos = (durum: number) => new Response(null, { status: durum });

export async function POST(request: Request) {
  const govde = await sinirliGovdeOku(request, 1024);
  if (govde.tur === "buyuk") return bos(413);
  let v: unknown = null;
  try {
    if (govde.tur === "tamam") v = JSON.parse(govde.metin);
  } catch {
    // aşağıda 400
  }
  const t = talepOku(v);
  if (!t) return bos(400);
  // Sınıra takılan kullanıcı yine servise ulaşır: WhatsApp/e-posta mesajı bu isteğin yanıtını beklemez (gonder.ts).
  if (!(await talepIzni(request.headers, t))) return bos(429);
  const ham = request.headers.get("cf-ipcountry") ?? request.headers.get("x-vercel-ip-country");
  try {
    await talepKaydet(t, ham && /^[A-Za-z]{2}$/.test(ham) ? ham.toUpperCase() : null);
  } catch (e) {
    console.error("[talep]", e instanceof Error ? e.message : e);
    return bos(503);
  }
  return bos(204);
}
