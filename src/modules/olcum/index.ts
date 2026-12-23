// Sahip: B. Ürün sayfasının kullandığı ölçüm yüzeyi (sözleşme: docs/sozlesmeler.md bölüm 1).
// Sunucu tarafı yazım ayrı dosyada (server.ts) ve yalnızca /api/track tarafından kullanılır.
export { track, TrackOnMount, TrackedLink, useBolumOlcumu } from "./client";
