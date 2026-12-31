// Sahip: A. Panel önizlemesi: sihirbazda yüklenen (henüz onaylanmamış) kılavuz PDF'ini açar. /admin Basic Auth
// arkasında (src/proxy.ts). Dosya özel `kaynak` kovasında; kısa ömürlü imzalı adrese yönlendirilir. Yalnızca kendi
// kovamızın adres biçimi kabul edilir (açık yönlendirme yok).
import { imzaliYonlendir, kendiPdfYolu, yayinOneki } from "@/lib/export/pdf-depo";
import { getServiceSupabase } from "@/lib/supabase";
import { rotaEngeli } from "../../yetki";

export async function GET(request: Request) {
  const engel = rotaEngeli(request);
  if (engel) return engel;
  const sb = getServiceSupabase();
  if (!sb) return Response.json({ error: "unavailable" }, { status: 503 });
  const yol = kendiPdfYolu(new URL(request.url).searchParams.get("adres"), yayinOneki(sb));
  if (!yol) return Response.json({ error: "invalid_request" }, { status: 400 });
  return imzaliYonlendir(sb, yol, () => Response.json({ error: "not_found" }, { status: 404 }));
}
