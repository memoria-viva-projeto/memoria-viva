import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { sessao } from "../../dados/conta.js";
import { daApi } from "./memoriasServidor.js";
import { capaDe, tituloDe, textoQuando } from "./guardados.js";
import { Miniatura } from "./midia.jsx";
import { Link, ROTAS } from "./rotas.jsx";
import Icone from "./Icone.jsx";
import InteracoesFamilia from "./InteracoesFamilia.jsx";

export default function FeedFamilia({ completo = false, idFamilia = null }) {
  const [pagina, setPagina] = useState(null), [erro, setErro] = useState("");
  const [limite, setLimite] = useState(6), [tentativa, setTentativa] = useState(0);
  const conta = sessao.idUsuario;
  const [filtro,setFiltro]=useState(()=>idFamilia?String(idFamilia):new URLSearchParams(window.location.search).get("acervo")||"todas");
  const [apagando,setApagando]=useState(null);
  const excluir=async m=>{
    try { await api(`/memorias/${m.servidor}`,{metodo:"DELETE",conta});setPagina(p=>p?({...p,memorias:p.memorias.filter(x=>x.id!==m.id)}):null);setTentativa(n=>n+1); }
    catch(e){setErro(e.message);}finally{setApagando(null);}
  };
  useEffect(() => {
    let ativa = true, emCurso = false;
    async function carregar() {
      if (emCurso || document.hidden) return;
      emCurso = true;
      try {
        const r = await api(`/feed-familia?limite=${limite}${filtro==="minhas"?"&minhas=sim":/^\d+$/.test(filtro)?"&acervo="+filtro:""}`, { conta });
        if (ativa) { setPagina({ memorias: r.memorias.map(daApi), proxima: r.proxima }); setErro(""); }
      } catch(e) { if (ativa) { setErro(e.message); setPagina(null); } }
      finally { emCurso = false; }
    }
    carregar();
    const timer = setInterval(carregar, 15000);
    window.addEventListener("focus", carregar);
    document.addEventListener("visibilitychange", carregar);
    return () => { ativa = false; emCurso = false; clearInterval(timer); window.removeEventListener("focus", carregar); document.removeEventListener("visibilitychange", carregar); };
  }, [conta, limite, tentativa, filtro]);
  return <section className="ff" aria-label="Feed da família">
    <div className="ff-cab"><div><h2 className="c-h2">Feed da família</h2><p>Memórias compartilhadas pelas famílias das quais você faz parte.</p></div><button className="btn btn-s btn-sm" type="button" onClick={() => setTentativa(n=>n+1)}><Icone nome="trocar" tam={18}/>Atualizar</button></div>
    {!idFamilia && <label className="ac-filtro">Filtrar publicações <select value={filtro} onChange={e=>{setPagina(null);setLimite(6);setFiltro(e.target.value);}}><option value="todas">Todas as famílias</option><option value="minhas">Minhas publicações</option>{sessao.familias.map(f=><option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>}
    {erro && <p className="ed-erro" role="alert">{erro}</p>}
    {!pagina && !erro && <p role="status">Abrindo o feed…</p>}
    {pagina?.memorias.length === 0 && <p className="hs-vazio">Ainda não há publicações compartilhadas. As memórias privadas não aparecem aqui.</p>}
    {pagina?.memorias.map(m => {
      const destino = m.minhaFamilia ? `${ROTAS.memoria}/${m.id}` : `${ROTAS.familias}/${m.idFamilia}/memoria/${m.id}`;
      return <article key={m.id} className="mm-pub ff-post">
        <div className="ff-post-cab"><b>{m.autor || "Familiar"}</b><span>{m.familiaNome} · {m.tipo === "album" ? "Álbum" : "Fotografia"}</span></div>
        <Link className="ff-foto" para={destino}><Miniatura key={`${m.id}-${tentativa}`} arq={capaDe(m)} alt={tituloDe(m)} mostrarAviso /><span className="sr">Abrir memória</span></Link>
        <div className="ff-post-corpo"><Link className="ff-titulo" para={destino}>{tituloDe(m)}</Link>{textoQuando(m) && <small>{textoQuando(m)}</small>}{m.descricao && <p>{m.descricao}</p>}{m.pessoas?.length > 0 && <small><b>Pessoas mencionadas:</b> {m.pessoas.join(", ")}</small>}<Link className="btn-l" para={destino}>Ver memória completa</Link></div>
        <InteracoesFamilia idMemoria={m.servidor} />
        {((m.minhaPublicacao && !m.minhaFamilia) || (m.minhaFamilia && !m.minhaPublicacao)) && <div className="ff-post-corpo">{apagando===m.id?<><p>Remover só esta publicação deste feed? As outras cópias não mudam.</p><button type="button" className="btn btn-s" onClick={()=>excluir(m)}>Confirmar remoção</button> <button type="button" className="btn-l" onClick={()=>setApagando(null)}>Cancelar</button></>:<button type="button" className="btn-l" onClick={()=>setApagando(m.id)}>{m.minhaPublicacao?"Remover minha publicação":"Remover publicação da família"}</button>}</div>}
      </article>;
    })}
    {completo && pagina?.proxima && limite < 100 && <button className="btn btn-s" type="button" onClick={() => setLimite(n=>Math.min(n+6,100))}>Ver mais publicações</button>}
    {!completo && pagina?.memorias.length > 0 && <Link className="btn btn-s" para={ROTAS.historia+"?aba=feed"}>Ver feed completo</Link>}
    {completo && limite >= 100 && pagina?.proxima && <p>Mostrando as 100 publicações mais recentes.</p>}
  </section>;
}
