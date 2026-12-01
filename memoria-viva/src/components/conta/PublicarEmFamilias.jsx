import { useEffect,useState } from "react";
import { api } from "../../api.js";
import { sessao } from "../../dados/conta.js";
import { useAcervos } from "./Acervos.jsx";
import { Link, ROTAS } from "./rotas.jsx";
export function SelecionarFamilias({dados,selecionadas,onChange,jaPublicadas=[]}) {
  const destinos=dados?.acervos.filter(a=>a.papel!=="dona")||[];
  return destinos.length>0&&<div className="ac-destinos">
    <p><b>Compartilhar também nestas famílias:</b></p>
    {destinos.map(a=><label key={a.id}><input type="checkbox" checked={jaPublicadas.includes(a.id)||selecionadas.includes(a.id)} disabled={jaPublicadas.includes(a.id)||!a.podePublicar} onChange={e=>onChange(e.target.checked?[...selecionadas,a.id]:selecionadas.filter(x=>x!==a.id))}/><span>{a.nome} · {a.plano}{jaPublicadas.includes(a.id)?" (já publicada)":!a.podePublicar?" (indisponível)":""}</span></label>)}
    <p className="ed-dica">Cada família recebe uma cópia independente, com suas próprias curtidas e comentários. A original continua no seu acervo e ocupa espaço nele; cada cópia ocupa espaço no destino.</p>
  </div>;
}
export const publicarEmFamilias=(m, familias)=>api(`/memorias/${m.servidor}/publicar`,{corpo:{familias},conta:sessao.idUsuario});
export default function PublicarEmFamilias({m}) {
  const {dados,erro:erroAcervos}=useAcervos();
  const [selecionadas,setSelecionadas]=useState([]),[ja,setJa]=useState([]),[erro,setErro]=useState(""),[carregou,setCarregou]=useState(false),[ocupado,setOcupado]=useState(false),[msg,setMsg]=useState("");
  useEffect(()=>{
    let ativo=true;
    api(`/memorias/${m.servidor}/publicacoes`,{conta:sessao.idUsuario}).then(x=>{if(ativo){setJa(x);setCarregou(true);}}).catch(e=>{if(ativo)setErro(e.message);});
    return ()=>{ativo=false;};
  },[m.servidor]);
  const publicar=async()=>{
    setOcupado(true);setErro("");setMsg("");
    try{
      const r=await publicarEmFamilias(m,selecionadas);
      setJa(x=>[...x,...r.filter(n=>!x.some(o=>o.idFamilia===n.idFamilia))]);setSelecionadas([]);setMsg("Publicação concluída nas famílias selecionadas.");
    }catch(e){setErro(e.message);}finally{setOcupado(false);}
  };
  if(!dados?.acervos.some(a=>a.papel!=="dona")&&!erroAcervos) return null;
  return <section className="fm-previa ac-card">
    <h2 className="c-h2">Publicar em outras famílias</h2>
    {erroAcervos&&<p className="ed-erro">{erroAcervos}</p>}
    {carregou&&<fieldset disabled={ocupado} className="mv-visibilidade"><SelecionarFamilias dados={dados} selecionadas={selecionadas} onChange={setSelecionadas} jaPublicadas={ja.map(x=>x.idFamilia)}/></fieldset>}
    {ja.map(x=><p key={x.idFamilia}><Link className="btn-l" para={`${ROTAS.familias}/${x.idFamilia}/memoria/srv-${x.idMemoria}`}>Ver publicação · {dados?.acervos.find(a=>a.id===x.idFamilia)?.nome||"Família"}</Link></p>)}
    {erro&&<p className="ed-erro" role="alert">{erro}</p>}{msg&&<p role="status">{msg}</p>}
    <button type="button" className="btn btn-p" disabled={ocupado||!carregou||!selecionadas.length} onClick={publicar}>{ocupado?"Publicando…":"Publicar nas selecionadas"}</button>
  </section>;
}
