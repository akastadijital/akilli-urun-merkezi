Betikler: scripts/kilavuz/ (A: kılavuz hattı), scripts/demo/ ve scripts/3d/ (B).

- `scripts/kilavuz/paket-sql.ts` (A): kılavuz paketini doğrular, taslak aktarım ve yayın SQL'i üretir (`npm run kilavuz -- …`, bkz. docs/kilavuz-paketi.md).
- `scripts/canli/canli.ts` (A): canlıya çıkış araçları, hiçbir şey yazmaz: `npm run canli '--' duman <adres> [--urun <slug>] [--canli] [--sohbet]` (HTTP duman testi) ve `npm run canli '--' denetim-sql` (DB güvenlik denetimi SQL'i, `supabase/denetim.sql`). PowerShell'de `'--'` tırnaklı yazılır. Bkz. docs/oneriler/2026-12-11-canliya-cikis.md.
- `scripts/3d/hazirla.ts` (B): 3D modeli denetler ve web'e hazırlar: `npm run 3d -- denetle|hazirla` (bkz. scripts/3d/README.md).
- `scripts/demo/demo.ts` (B): kişisel satış demosu hattı: `npm run demo -- denetle|hazirla|suresi-dolan` (bkz. demolar/README.md).
