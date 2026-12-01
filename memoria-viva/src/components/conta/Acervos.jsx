import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { sessao } from "../../dados/conta.js";
import { Link, ROTAS } from "./rotas.jsx";
import { EntrarEmFamilia } from "./Convites.jsx";
import Icone from "./Icone.jsx";

const gb = n => n == null ? "—" : `${(n / 1024**3).toLocaleString("pt-BR",{maximumFractionDigits:3})} GB`;
export function useAcervos() {
  const [dados,setDados]=useState(null), [erro,setErro]=useState("");
  useEffect(()=>{
    if(!sessao.idUsuario) return;
    let ativo=true;
    api("/conta/plano",{conta:sessao.idUsuario}).then(d=>{if(ativo)setDados(d);}).catch(e=>{if(ativo)setErro(e.message);});
    return ()=>{ativo=false;};
  },[]);
  return {dados,erro};
}
export function ResumoAcervo({ a }) {
  if(!a) return null;
  return <div className="ac-resumo">
    <strong>{a.plano}</strong>
    <span>{a.pessoas.usadas} de {a.pessoas.limite ?? "∞"} pessoas · {gb(a.espaco?.usadoBytes)} de {gb(a.espaco?.limiteBytes)}</span>
    <span>IA: {a.iaUsadasMes ?? 0} de {a.conversasMes ?? "∞"} mensagens neste mês.</span>
    {a.papel!=="dona" && <span>Plano de {a.dona}; não altera sua assinatura.</span>}
    {!a.podePublicar && a.papel!=="dona" && <span className="ed-dica">Novas publicações podem estar bloqueadas pelos limites deste plano.</span>}
  </div>;
}
export default function Acervos({ ir, real }) {
  const {dados,erro}=useAcervos();
  return <div className="c-wrap fm">
    <h1 className="fm-titulo" tabIndex={-1}>Meus acervos</h1>
    <p>Seu espaço pessoal e cada família têm memórias, permissões e limites próprios.</p>
    {!real ? <section className="fm-previa"><h2 className="c-h2">Acervo de demonstração</h2><p>Explore a família fictícia. Crie uma conta para entrar em outras famílias.</p><Link className="btn btn-p" para={ROTAS.familia}>Abrir família de exemplo</Link></section> : <>
      {erro && <p role="alert" className="ed-erro">{erro}</p>}
      {!dados && !erro && <p role="status">Carregando acervos…</p>}
      {dados && <>
        <section className="fm-previa ac-card"><span className="mao">só seu</span><h2 className="c-h2">Acervo pessoal</h2><p>Seu plano: <b>{dados.plano.nome}</b>. Suas memórias privadas permanecem aqui.</p><div className="ac-acoes"><Link className="btn btn-p" para={ROTAS.historia+"?aba=biblioteca"}>Minha biblioteca</Link><Link className="btn btn-s" para={ROTAS.planos}>Meu plano</Link></div></section>
        {dados.acervos.map(a=><section className="fm-previa ac-card" key={a.id}>
          <span className="mao">{a.papel==="dona"?"você administra":"você participa"}</span>
          <h2 className="c-h2">{a.nome}</h2><ResumoAcervo a={a}/>
          <div className="ac-acoes">
            <Link className="btn btn-p" para={a.papel==="dona"?ROTAS.familia:`${ROTAS.familias}/${a.id}`}>Abrir família</Link>
            {(a.papel!=="dona"||dados.plano.feedFamilia)&&<Link className="btn btn-s" para={ROTAS.historia+`?aba=feed&acervo=${a.id}`}>Ver feed</Link>}
          </div>
        </section>)}
      </>}
      <EntrarEmFamilia onEntrou={f=>ir(`${ROTAS.familias}/${f.id}`)}/>
    </>}
  </div>;
}
