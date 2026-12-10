import { useEffect, useState } from "react";

/**
 * Píxeles que tapa el teclado del celular en la parte baja de la pantalla.
 * Sirve para que los paneles flotantes (chat) suban y su barra de escribir no quede oculta.
 * En escritorio (o si el navegador no lo soporta) siempre es 0.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return inset;
}
