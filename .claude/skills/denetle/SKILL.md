---
name: denetle
description: Yapılan işi ayrı ve salt-okunur bir denetçiye övgüsüz, kanıtlı denetletir (mühendis, CE denetçisi, müşteri gözü ve diğer denetçilerin denetimi); sonunda GEÇTİ / KOŞULLU / REDDEDİLDİ kararı verir.
argument-hint: "[konu, dosya ya da PR no; boşsa bu dal]"
context: fork
agent: denetci
disable-model-invocation: true
---

Denetimi talimatındaki sırayla baştan sona yap ve yalnız istenen çıktıyı ver.

Kapsam: $ARGUMENTS

Kapsam boşsa bu dalın `origin/main`'e göre farkını, fark yoksa ürünün bugünkü hâlini denetle. Kapsam yazısındaki "bitti", "çalışıyor" gibi sözleri iddia say, sına.
