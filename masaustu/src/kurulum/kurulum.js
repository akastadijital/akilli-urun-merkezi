// Anahtar alanı boş bırakılırsa mevcut kayıtlı değer korunur (ana süreç birleştirir).
// İlk kurulumda gerekli alanların hepsi dolu olmalıdır. Anahtarlar ekrana geri yazılmaz.
(function () {
  var form = document.getElementById("form");
  var buton = document.getElementById("kaydet");
  var ALANLAR = ["supabaseServis", "githubBelirteci", "anthropic"];
  var kayitli = { supabaseServis: false, githubBelirteci: false, anthropic: false };

  function hataYaz(id, m) { document.getElementById("hata-" + id).textContent = m || ""; }
  function temizle() { ["genel"].concat(ALANLAR).forEach(function (k) { hataYaz(k, ""); }); }

  window.kurulum.mevcut().then(function (m) {
    kayitli.supabaseServis = !!m.supabaseVar;
    kayitli.githubBelirteci = !!m.githubVar;
    kayitli.anthropic = !!m.anthropicVar;
    ALANLAR.forEach(function (k) { document.getElementById("rozet-" + k).hidden = !kayitli[k]; });
    // Açılışta kayıtlı anahtar reddedildiyse ilgili alanın altında göster.
    if (m.hata && ALANLAR.indexOf(m.hata.alan) !== -1) {
      hataYaz(m.hata.alan, m.hata.mesaj);
      document.getElementById(m.hata.alan).focus();
    }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    temizle();
    var deger = {};
    ALANLAR.forEach(function (k) { deger[k] = document.getElementById(k).value.trim(); });
    var eksik = false;
    ["supabaseServis", "githubBelirteci"].forEach(function (k) {
      if (!deger[k] && !kayitli[k]) { hataYaz(k, "Bu alan gerekli."); eksik = true; }
    });
    if (eksik) return;

    buton.disabled = true;
    buton.textContent = "Doğrulanıyor…";
    var istek = { supabaseServis: deger.supabaseServis, githubBelirteci: deger.githubBelirteci };
    if (deger.anthropic) istek.anthropic = deger.anthropic;
    window.kurulum.kaydet(istek).then(function (s) {
      if (s && s.tamam === false) hataYaz(s.alan, s.mesaj);
    }, function () {
      hataYaz("genel", "Kaydedilemedi. Yeniden deneyin.");
    }).then(function () {
      buton.disabled = false;
      buton.textContent = "Kaydet ve başlat";
    });
  });
})();
