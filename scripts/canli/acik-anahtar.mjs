// NEXT_PUBLIC_* değerleri tarayıcıya ve herkese açık kurulum dosyasına gömülür: buraya yanlışlıkla servis (secret)
// anahtarı yapıştırılırsa derleme durur. Kullanan: Dockerfile, masaustu/scripts/yapilandirma.mjs.
export function acikAnahtarMi(k) {
  if (/^sb_publishable_[\w-]+$/.test(k)) return true;
  try {
    return JSON.parse(Buffer.from(k.split(".")[1], "base64url").toString("utf8")).role === "anon";
  } catch {
    return false;
  }
}

if (process.argv[1]?.endsWith("acik-anahtar.mjs")) {
  const k = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (k && !acikAnahtarMi(k)) {
    console.error("NEXT_PUBLIC_SUPABASE_ANON_KEY yayınlanabilir (sb_publishable_ ya da anon) anahtar değil. Servis anahtarı buraya girmez.");
    process.exit(1);
  }
}
