// Ürün sayfasının (/p/<slug>) sekme/paylaşım başlığı: ürün adı (model ayrıysa eklenir) · firma.
export function sayfaBasligi(ad: string, model: string, firma: string | null): string {
  const urun = model && !ad.toLowerCase().includes(model.toLowerCase()) ? `${ad} ${model}` : ad;
  return firma ? `${urun} · ${firma}` : urun;
}
