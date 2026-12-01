import { useEffect,useState } from "react";
import { api } from "../../api.js";
import { sessao } from "../../dados/conta.js";
import { daApi } from "./memoriasServidor.js";
import Memoria from "./Memoria.jsx";
// Abre diretamente do servidor: não depende da lista carregada no início da sessão.
export default function MemoriaServidor({id, ...props}) {
  const [m,setM]=useState(null),[carregou,setCarregou]=useState(false),[falhou,setFalhou]=useState(false);
  useEffect(()=>{
    let ativo=true;
    setM(null);setCarregou(false);setFalhou(false);
    api(`/memorias/${id.replace(/^srv-/,"")}`,{conta:sessao.idUsuario})
      .then(r=>{if(ativo)setM(daApi(r));})
      .catch(e=>{if(ativo&&e.status!==404)setFalhou(true);})
      .finally(()=>{if(ativo)setCarregou(true);});
    return ()=>{ativo=false;};
  },[id]);
  return <Memoria {...props} id={id} guardadas={m?[m]:[]} carregou={carregou} falhaServidor={falhou}/>;
}
