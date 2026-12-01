import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FaixaAzulejos from "../../src/components/FaixaAzulejos.jsx";
import { criarPintorAzulejos, dimensoesCanvas } from "../../src/azulejosCanvas.js";

function canvasFicticio() {
  const g = { setTransform: vi.fn(), save: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), arc: vi.fn(),
    closePath: vi.fn(), lineTo: vi.fn(), rect: vi.fn(), fill: vi.fn(), restore: vi.fn() };
  const canvas = { width: 300, height: 150, getContext: vi.fn(() => g) };
  return { canvas, g };
}

describe("azulejos: tamanho independente do buffer de pixels", () => {
  it("usa uma caixa externa com canvas interno separado", () => {
    const html = renderToStaticMarkup(React.createElement(FaixaAzulejos, { className: "pp-faixa", semente: "Teste" }));
    expect(html).toContain('<span class="faixa-azulejos pp-faixa" aria-hidden="true"><canvas class="faixa-azulejos-canvas"');
  });

  it.each([1, 1.25, 1.5, 2, 3])("manter tela estável com DPR %s", (dpr) => {
    const { canvas, g } = canvasFicticio();
    const p = criarPintorAzulejos(canvas, { semente:"Família Teste", tamanho:26 });
    expect(p.atualizar(580, 26, dpr)).toBe(true);
    expect(canvas.width).toBe(Math.floor(580 * Math.min(dpr, 2)));
    expect(canvas.height).toBe(Math.floor(26 * Math.min(dpr, 2)));
    for (let i=0; i<50; i++) expect(p.atualizar(580, 26, dpr)).toBe(false);
    expect(canvas.getContext).toHaveBeenCalledTimes(1);
    expect(g.setTransform).toHaveBeenCalledTimes(1);
  });

  it("redimensiona ao trocar monitor / celular sem acumular escala", () => {
    const { canvas, g } = canvasFicticio();
    const p = criarPintorAzulejos(canvas, { semente:"Família", tamanho:26 });
    for (const [width, dpr] of [[1100,1],[375,2],[375,1.25],[690,1.5],[1100,1]]) {
      expect(p.atualizar(width,26,dpr)).toBe(true);
      expect(canvas.width).toBe(Math.floor(width*dpr));
      expect(canvas.height).toBe(Math.floor(26*dpr));
      expect(p.atualizar(width,26,dpr)).toBe(false);
    }
    expect(g.setTransform).toHaveBeenCalledTimes(5);
  });

  it("ignora dimensões zeradas e não gira peças invisíveis", () => {
    const { canvas, g } = canvasFicticio();
    const p = criarPintorAzulejos(canvas, { semente:"Família", tamanho:26 });
    expect(p.atualizar(0,26,2)).toBe(false);
    expect(() => p.girar()).not.toThrow();
    expect(canvas.getContext).not.toHaveBeenCalled();
    expect(p.atualizar(350,26,2)).toBe(true);
    const n = g.fill.mock.calls.length;
    expect(p.atualizar(0,0,2)).toBe(false);
    p.girar();
    expect(g.fill.mock.calls.length).toBe(n);
    expect(p.atualizar(350,26,2)).toBe(true);
  });

  it("limita buffer anormal sem ultrapassar memória configurada", () => {
    const r = dimensoesCanvas(20000,20000,2);
    expect(r.largura).toBeLessThanOrEqual(4096);
    expect(r.altura).toBeLessThanOrEqual(4096);
    expect(r.largura*r.altura).toBeLessThanOrEqual(8*1024*1024);
    expect(dimensoesCanvas(Infinity,100,2)).toBeNull();
  });
});
