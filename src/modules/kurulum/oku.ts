// Sahip: B. PostgREST bir seferde en çok 1000 satır döner (max-rows): tablonun tamamı .range() ile sayfa sayfa okunur.

type Sayfa<T> = (bas: number, son: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

/** Kısa (boyuttan az) sayfa gelene kadar okur. Hata fırlatır: yarım liste dönmez. Sorgu kararlı sıralı olmalı. */
export async function tumunuOku<T>(sayfa: Sayfa<T>, boyut = 1000): Promise<T[]> {
  const hepsi: T[] = [];
  for (let bas = 0; ; bas += boyut) {
    const r = await sayfa(bas, bas + boyut - 1);
    if (r.error) throw r.error;
    const satirlar = r.data ?? [];
    hepsi.push(...satirlar);
    if (satirlar.length < boyut) return hepsi;
  }
}
