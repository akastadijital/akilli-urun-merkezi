"use client";
// Sahip: A. Adresteki bölüme (#teslim, #<ürün>) iner. İçerik sonradan akan sayfada tarayıcı çapayı bulamadan vazgeçiyor.
import { useEffect } from "react";

export function CapayaGit() {
  useEffect(() => {
    const hedef = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!hedef) return;
    hedef.closest("details")?.setAttribute("open", "");
    hedef.scrollIntoView();
  }, []);
  return null;
}
