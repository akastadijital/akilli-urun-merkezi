// Sahip: A. Sunucu açılışında bir kez çalışır (site ve masaüstü uygulamasının içindeki sunucu).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { saklamaZamanla } = await import("./modules/talep/saklama");
  saklamaZamanla();
}
