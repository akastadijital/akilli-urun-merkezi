// Mesaj ve günlük textContent ile yazılır (HTML olarak yorumlanmaz).
(function () {
  var yeniden = document.getElementById("yeniden");
  var anahtar = document.getElementById("anahtar");

  window.hata.bilgi().then(function (b) {
    document.getElementById("mesaj").textContent = b.mesaj || "Bilinmeyen hata.";
    document.getElementById("gunluk").textContent = (b.gunluk && b.gunluk.length) ? b.gunluk.join("\n") : "(günlük boş)";
  });

  yeniden.addEventListener("click", function () {
    yeniden.disabled = true;
    yeniden.textContent = "Başlatılıyor…";
    window.hata.yenidenDene();
  });
  anahtar.addEventListener("click", function () {
    window.hata.anahtarlariDegistir();
  });
})();
