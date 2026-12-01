import React, { useEffect, useRef } from "react";
import { reduzirMovimento } from "../azulejaria.js";
import { criarPintorAzulejos } from "../azulejosCanvas.js";

/** A caixa define o tamanho CSS; o canvas absoluto só desenha dentro dela. */
export default function FaixaAzulejos({ semente, tamanho = 56, girar = true, pares, className }) {
  const caixa = useRef(null);
  const tela = useRef(null);

  useEffect(() => {
    const el = caixa.current;
    const pintor = criarPintorAzulejos(tela.current, { semente, tamanho, pares });
    let quadro = null, consultaDpr;

    const desenhar = () => {
      quadro = null;
      pintor.atualizar(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
    };
    const agendar = () => {
      if (quadro === null) quadro = window.requestAnimationFrame(desenhar);
    };
    // A tela pode mudar de monitor ou de zoom sem mudar suas medidas CSS.
    const aoMudarDpr = () => {
      observarDpr();
      agendar();
    };
    const observarDpr = () => {
      consultaDpr?.removeEventListener?.("change", aoMudarDpr);
      consultaDpr = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      consultaDpr.addEventListener?.("change", aoMudarDpr);
    };
    desenhar();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(agendar) : null;
    ro?.observe(el);
    window.addEventListener("resize", agendar);
    observarDpr();

    const timer = girar && !reduzirMovimento() ? setInterval(() => pintor.girar(), 700) : undefined;
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", agendar);
      consultaDpr?.removeEventListener?.("change", aoMudarDpr);
      if (quadro !== null) window.cancelAnimationFrame(quadro);
      clearInterval(timer);
    };
  }, [semente, tamanho, girar, pares]);

  // Com className, o CSS dimensiona o painel; sem ele, é uma faixa de uma peça.
  return <span ref={caixa} className={`faixa-azulejos ${className || "strip"}`} style={className ? undefined : { height: tamanho }} aria-hidden="true">
    <canvas ref={tela} className="faixa-azulejos-canvas" />
  </span>;
}
