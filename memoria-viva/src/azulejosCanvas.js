// A medida CSS vem do contêiner, nunca dos atributos width/height do canvas.
// O buffer em pixels físicos não deve participar do cálculo do layout.
import { desenharPeca, planejar } from "./azulejaria.js";

const MAX_LADO = 4096;
const MAX_PIXELS = 8 * 1024 * 1024;

export function dimensoesCanvas(largura, altura, dpr = 1) {
  if (!Number.isFinite(largura) || !Number.isFinite(altura) || largura <= 0 || altura <= 0) return null;
  const escala = Math.min(
    Number.isFinite(dpr) && dpr > 0 ? dpr : 1, 2,
    MAX_LADO / largura, MAX_LADO / altura, Math.sqrt(MAX_PIXELS / (largura * altura)),
  );
  return {
    largura: Math.max(1, Math.floor(largura * escala)),
    altura: Math.max(1, Math.floor(altura * escala)),
  };
}

/** Pintor independente do layout; redesenha só quando a medida CSS ou o buffer mudam. */
export function criarPintorAzulejos(canvas, { semente, tamanho, pares }) {
  let anterior = null, g = null, plano = [], cols = 0, peca = tamanho;
  const desenhar = (p, i) => desenharPeca(g, p.k, (i % cols) * peca, Math.floor(i / cols) * peca, peca, p.fundo, p.cor, p.giro);
  return {
    atualizar(largura, altura, dpr) {
      const buffer = dimensoesCanvas(largura, altura, dpr);
      if (!buffer) {
        // Uma aba, painel ou rota oculta pode medir zero. Não aloca, não anima.
        anterior = null; plano = []; g = null;
        return false;
      }
      const chave = `${largura}:${altura}:${buffer.largura}:${buffer.altura}`;
      if (anterior === chave) return false;
      canvas.width = buffer.largura;
      canvas.height = buffer.altura;
      g = canvas.getContext("2d");
      if (!g) { plano = []; anterior = null; return false; }
      g.setTransform(buffer.largura / largura, 0, 0, buffer.altura / altura, 0, 0);
      // Proteção extra para dimensões anormais; não altera o tamanho usual das peças.
      peca = Math.max(tamanho, Math.ceil(largura / 128), Math.ceil(altura / 128));
      cols = Math.ceil(largura / peca);
      plano = planejar(semente, cols * Math.ceil(altura / peca), pares);
      plano.forEach(desenhar);
      anterior = chave;
      return true;
    },
    girar() {
      if (!g || !plano.length) return;
      for (let n = 0; n < 2; n++) {
        const i = Math.floor(Math.random() * plano.length);
        const p = plano[i];
        p.giro = (p.giro + 1) % 4;
        desenhar(p, i);
      }
    },
  };
}
