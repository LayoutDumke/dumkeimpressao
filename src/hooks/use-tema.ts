import { useEffect, useState } from "react";

export type Tema = "escuro" | "claro";
const CHAVE = "dumke-tema";

export function aplicarTemaSalvo() {
  if (typeof window === "undefined") return;
  const t = localStorage.getItem(CHAVE) === "claro" ? "claro" : "escuro";
  document.documentElement.classList.toggle("light", t === "claro");
}

export function useTema() {
  const [tema, setTema] = useState<Tema>("escuro");
  useEffect(() => {
    setTema(localStorage.getItem(CHAVE) === "claro" ? "claro" : "escuro");
  }, []);
  function alternar() {
    const novo: Tema = tema === "claro" ? "escuro" : "claro";
    localStorage.setItem(CHAVE, novo);
    document.documentElement.classList.toggle("light", novo === "claro");
    setTema(novo);
  }
  return { tema, alternar };
}
