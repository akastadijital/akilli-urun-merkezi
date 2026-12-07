// Sahip: A. AI servis asistanı uç noktası: ŞİMDİLİK İSKELET.
// Sözleşme: ChatRequest -> ChatAnswer (src/lib/contracts.ts). Gerçek akış (sonraki PR):
//   1. ürünü ve onaylı kılavuz parçalarını getir (partContext varsa o parçayı öncele),
//   2. yalnızca bu parçalarla LLM'e sor; kaynak sayfa dön, bilmiyorsa uydurma,
//   3. risk (is_risk) varsa risk=true; chat_logs'a konu özetini yaz (ham metin yok),
//   4. hız sınırı ve kötüye kullanım koruması.
// İskelet hiçbir şey uydurmaz: her soruyu servise aktarır.
import type { ChatAnswer } from "@/lib/contracts";
import { parseChatRequest } from "@/lib/validate";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const req = parseChatRequest(body);
  if (!req) return Response.json({ error: "invalid_request" }, { status: 400 });

  const answer: ChatAnswer = { answer: "", sources: [], risk: false, handoff: true };
  return Response.json(answer);
}
