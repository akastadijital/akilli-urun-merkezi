# Akıllı Ürün Merkezi

B2B üreticiler için tek QR'dan açılan ürün sayfası: yönetmeliğe uygun çok dilli dijital kılavuz, kaynaklı AI servis asistanı, 3D/AR ve ölçüm.

- Proje tanıtımı: [`docs/proje-tanitim.md`](docs/proje-tanitim.md)
- Claude Code kurulumu (yerel ve bulut): [`KURULUM.md`](KURULUM.md)
- Proje kuralları: [`CLAUDE.md`](CLAUDE.md)
- Kararlar: [`docs/kararlar.md`](docs/kararlar.md)

## Geliştirme

```
npm install
cp .env.example .env.local   # Supabase bilgileri boşsa örnek veriyle çalışır
npm run dev                  # http://localhost:3000/p/pk-200
```

Veri modeli: `supabase/migrations/0001_init.sql` (Supabase SQL Editor'da veya Supabase MCP ile uygulanır).
