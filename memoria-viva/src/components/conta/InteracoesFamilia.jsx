import { useEffect, useRef, useState } from "react";
import { api } from "../../api.js";
import { sessao } from "../../dados/conta.js";
import Icone from "./Icone.jsx";

const MOTIVOS = { privacidade: "Privacidade ou uso indevido de imagem", inapropriado: "Conteúdo inadequado", informacao_incorreta: "Informação incorreta", outro: "Outro motivo" };

export default function InteracoesFamilia({ idMemoria }) {
  const [dados, setDados] = useState(null), [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false), [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState(""), [reportar, setReportar] = useState(false);
  const [motivo, setMotivo] = useState("privacidade"), [detalhes, setDetalhes] = useState("");
  const [aviso, setAviso] = useState("");
  const base = `/memorias/${idMemoria}/interacoes`;
  const conta = sessao.idUsuario;
  const bloqueio = useRef(false), rodada = useRef(0);
  useEffect(() => {
    let viva = true;
    const carregar = async () => {
      if (bloqueio.current || document.hidden) return;
      const n = ++rodada.current;
      try {
        const r = await api(base, { conta });
        if (viva && n === rodada.current) { setDados(r); setErro(""); }
      } catch (e) {
        if (viva && n === rodada.current) { if (e.status === 404) setDados(null); setErro(e.message); }
      }
    };
    carregar();
    const timer = setInterval(carregar, 25000);
    window.addEventListener("focus", carregar);
    return () => { viva = false; clearInterval(timer); window.removeEventListener("focus", carregar); };
  }, [base, conta]);
  async function acao(caminho, metodo, corpo, sucesso) {
    if (bloqueio.current) return;
    bloqueio.current = true; ++rodada.current; setOcupado(true); setErro(""); setAviso("");
    try {
      const r = await api(base + caminho, { metodo, corpo, conta });
      setDados(r); sucesso?.();
    } catch (e) { if (e.status === 404 && caminho !== "/comentarios") setDados(null); setErro(e.message); }
    finally { bloqueio.current = false; setOcupado(false); }
  }
  if (!dados) return <div className="ff-interacoes" role="status">{erro || "Carregando interações…"}</div>;
  return <section className="ff-interacoes" aria-label="Interações da família">
    <div className="ff-acoes">
      <button type="button" className={`mm-acao${dados.curtida.minha ? " on" : ""}`} aria-pressed={dados.curtida.minha} disabled={ocupado} onClick={() => acao("/curtida", "PUT", { ativo: !dados.curtida.minha })}><Icone nome="coracao" tam={20} />Curtir <span className="mm-n">{dados.curtida.total}</span></button>
      <button type="button" className={`mm-acao${dados.presenca.minha ? " on" : ""}`} aria-pressed={dados.presenca.minha} disabled={ocupado} onClick={() => acao("/presenca", "PUT", { ativo: !dados.presenca.minha })}><Icone nome="certo" tam={20} />Eu estava lá <span className="mm-n">{dados.presenca.total}</span></button>
      <button type="button" className={`mm-acao${aberto ? " on" : ""}`} aria-expanded={aberto} onClick={() => setAberto(!aberto)}><Icone nome="comentar" tam={20} />Comentar <span className="mm-n">{dados.totalComentarios}</span></button>
      {!dados.dona && <button type="button" className="mm-acao" disabled={dados.denunciado || ocupado} aria-expanded={reportar} onClick={() => setReportar(!reportar)}>{dados.denunciado ? "Reportado" : "⚑ Reportar"}</button>}
    </div>
    {dados.presentes.length > 0 && <p className="ff-presentes"><b>Estavam lá:</b> {dados.presentes.join(", ")}{dados.presenca.total > dados.presentes.length ? " e outras pessoas" : ""}</p>}
    {aberto && <div className="ff-painel">
      {dados.totalComentarios > dados.comentarios.length && <p>Mostrando os últimos {dados.comentarios.length} comentários.</p>}
      {dados.comentarios.length === 0 && <p>Nenhum comentário ainda. Que tal contar o que lembra?</p>}
      <ul className="ff-comentarios">{dados.comentarios.map(c => <li key={c.id}><div><b>{c.nome || "Familiar"}{c.meu ? " (você)" : ""}</b><small>{new Date(c.criadoEm).toLocaleString("pt-BR")}</small></div><p>{c.texto}</p>{c.podeApagar && <button type="button" className="btn-l" disabled={ocupado} onClick={() => { if (window.confirm("Apagar este comentário?")) acao(`/comentarios/${c.id}`, "DELETE"); }}>Apagar comentário</button>}</li>)}</ul>
      <form className="ff-form" onSubmit={e => { e.preventDefault(); if (texto.trim()) acao("/comentarios", "POST", { texto: texto.trim() }, () => setTexto("")); }}>
        <label>Seu comentário<textarea rows={2} maxLength={1000} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Conte o que lembra…" /></label>
        <button className="btn btn-p btn-sm" disabled={ocupado || !texto.trim()} type="submit">Publicar comentário</button>
      </form>
    </div>}
    {reportar && !dados.denunciado && !dados.dona && <form className="ff-painel ff-form" onSubmit={e => { e.preventDefault(); acao("/denuncias", "POST", { motivo, detalhes }, () => { setReportar(false); setDetalhes(""); setAviso("Denúncia registrada para análise do responsável pela família. A publicação não é removida automaticamente."); }); }}>
      <p><b>Reportar publicação</b></p><p>O responsável pelo acervo receberá o motivo e os detalhes, sem o seu nome na lista de denúncias.</p>
      <label>Motivo<select value={motivo} onChange={e => setMotivo(e.target.value)}>{Object.entries(MOTIVOS).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Detalhes (opcional)<textarea rows={2} maxLength={1000} value={detalhes} onChange={e => setDetalhes(e.target.value)} /></label>
      <div className="ff-form-botoes"><button type="submit" className="btn btn-p btn-sm" disabled={ocupado}>Enviar denúncia</button><button type="button" className="btn-l" onClick={() => setReportar(false)}>Cancelar</button></div>
    </form>}
    {dados.dona && dados.denuncias.length > 0 && <details className="ff-painel"><summary>Denúncias ({dados.denuncias.filter(d=>d.estado==="pendente").length} pendentes)</summary><ul className="ff-comentarios">{dados.denuncias.map(d => <li key={d.id}><b>{MOTIVOS[d.motivo]}</b><p>{d.detalhes}</p><small>{d.estado === "pendente" ? "Pendente" : "Analisada"}</small>{d.estado === "pendente" && <button className="btn-l" type="button" disabled={ocupado} onClick={() => acao(`/denuncias/${d.id}`, "PUT", {})}>Marcar como analisada</button>}</li>)}</ul><p>Revise o conteúdo e, se necessário, edite ou apague a memória.</p></details>}
    {aviso && <p role="status">{aviso}</p>}
    {erro && <p className="ed-erro" role="alert">{erro}</p>}
  </section>;
}
