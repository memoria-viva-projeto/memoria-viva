// Histórico separado, apenas em memória desta tela; não inclui os dados do acervo.
export function montarPedidoGemini(historico, texto) {
  const nova = { papel: "usuario", texto: texto.trim() };
  const ultimas = historico.slice(-8).map(m => ({ papel: m.papel, texto: m.texto.slice(0, 1500) }));
  const tamanho = () => ultimas.reduce((s, m) => s + m.texto.length, nova.texto.length);
  while (ultimas.length && (tamanho() > 6000 || ultimas[0].papel !== "usuario")) {
    ultimas.shift();
  }
  return [...ultimas, nova];
}

