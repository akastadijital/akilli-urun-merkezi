/**
 * Herkese açık okumaların (/p, /c, GS1, 3D kataloğu) en uzun süresi; aşılırsa supabase-js `error` döndürür,
 * data.ts hata sayfasına düşer. postgrest-js zaman aşımını (AbortError) yeniden denemez: en kötü süre budur.
 */
export const ACIK_OKUMA_ZAMAN_ASIMI_MS = 10_000;
