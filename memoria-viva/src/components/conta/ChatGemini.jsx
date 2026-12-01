import { useEffect, useRef, useState } from "react";
import { api } from "../../api.js";
import { useAcervos } from "./Acervos.jsx";
import Icone from "./Icone.jsx";
import { BotaoOuvir } from "./voz.jsx";

import { montarPedidoGemini } from "./geminiChat.js";

export default function ChatGemini({ confirmarNova, onConfirmarNova, onCancelarNova, onPensando, autorizo, setAutorizo }) {
  const {dados:acervos}=useAcervos();
  const [acervo,setAcervo]=useState("");
  const [status, setStatus] = useState("checando");
  const [mostrarPermissao, setMostrarPermissao] = useState(false);
  const [mensagens, setMensagens] = useState([]);
  const [rascunho, setRascunho] = useState("");
  const [pendente, setPendente] = useState("");
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const vivo = useRef(true);
  const bloqueio = useRef(false);
  const rolo = useRef(null);

  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; onPensando(false); };
  }, [onPensando]);

  useEffect(() => {
    let ativa = true;
    setStatus("checando");
    api("/ia/chat/status").then(dados => {
      if (ativa) setStatus(dados?.disponivel === true ? "pronto" : "sem-chave");
    }).catch(() => { if (ativa) setStatus("erro"); });
    return () => { ativa = false; };
  }, [tentativa]);

  useEffect(() => {
    if (rolo.current) rolo.current.scrollTop = rolo.current.scrollHeight;
  }, [mensagens, pendente, erro]);

  const enviar = async e => {
    e?.preventDefault();
    const texto = rascunho.trim();
    if (bloqueio.current || !autorizo || status !== "pronto" || !texto || texto.length > 1500) return;
    bloqueio.current = true;
    onPensando(true);
    setErro("");
    setPendente(texto);
    try {
      const dados = await api("/ia/chat", { corpo: { mensagens: montarPedidoGemini(mensagens, texto), autorizoEnvio: true, ...(acervo ? {idAcervo:Number(acervo)} : {}) } });
      if (!vivo.current) return;
      if (typeof dados?.resposta !== "string" || !dados.resposta.trim()) throw new Error("O assistente retornou uma resposta vazia.");
      setMensagens(ms => [...ms, { papel: "usuario", texto }, { papel: "assistente", texto: dados.resposta }]);
      setRascunho("");
    } catch (e) {
      if (vivo.current) setErro(e.message || "Não foi possível conversar com o Gemini.");
    } finally {
      bloqueio.current = false;
      if (vivo.current) { setPendente(""); onPensando(false); }
    }
  };
  const pensando = Boolean(pendente);
  return <>
    {autorizo && status === "pronto" && !mostrarPermissao ? <div className="cz-gemini-recolhido"><button type="button" className="btn-l" onClick={() => setMostrarPermissao(true)}>Privacidade e autorização</button></div> : <div className="cz-gemini-info">
      <p role="status">{status === "checando" ? "Verificando a API…" : status === "sem-chave"
        ? "Gemini sem chave configurada. Preencha GEMINI_API_KEY no .env.local e reinicie o servidor."
        : status === "erro" ? "Não foi possível consultar o servidor. Confira se npm run api está em execução."
        : "Google Gemini · API configurada. As respostas podem conter erros."}</p>
      {(status === "erro" || status === "sem-chave") && <button type="button" className="btn btn-s btn-sm" onClick={() => setTentativa(t => t + 1)}>Verificar novamente</button>}
      <label className="cz-gemini-consentimento">
        <input type="checkbox" checked={autorizo} disabled={status !== "pronto" || pensando} onChange={e => { setAutorizo(e.target.checked); setMostrarPermissao(false); }} />
        <span>Autorizo enviar os textos deste chat à Google. No teste gratuito, as mensagens podem ser usadas para melhorar produtos. Usarei apenas dados fictícios, sem dados pessoais, confidenciais ou sensíveis. <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Termos da Gemini API</a>.</span>
      </label>
      <p className="cz-gemini-nota">Não envia fotos, árvore familiar ou memórias salvas automaticamente. O histórico não é salvo pelo Memória Viva neste modo e desaparece ao sair ou trocar de modo.</p>
      {autorizo && <button className="btn-l" type="button" onClick={() => setMostrarPermissao(false)}>Recolher aviso</button>}
    </div>}
    <label className="cz-acervo">Usar a cota de <select value={acervo} disabled={pensando||mensagens.length>0} onChange={e=>setAcervo(e.target.value)}><option value="">Meu acervo pessoal</option>{acervos?.acervos.filter(a=>a.papel!=="dona"&&a.pessoas.limite!==1).map(a=><option key={a.id} value={a.id}>{a.nome} · {a.plano}</option>)}</select><span>{mensagens.length>0?"Nova conversa para trocar de acervo.":"Cada acervo tem sua cota mensal; o limite diário da conta permanece."}</span></label>
    <div className="cz-rolo" ref={rolo}>
      <ol className="cz-lista" role="log" aria-live="polite" aria-relevant="additions">
        <li className="cz-msg cz-ia"><div className="cz-balao"><p>Olá! Sou o Agente de memórias do Memória Viva. Posso ajudar você a estruturar uma história fictícia, pensar em perguntas ou contextualizar uma lembrança de exemplo. Por onde começamos?</p></div></li>
        {mensagens.map((m, i) => <li key={i} className={`cz-msg ${m.papel === "usuario" ? "cz-voce" : "cz-ia"}`}>
          <div className="cz-balao"><p className="sr">{m.papel === "usuario" ? "Você:" : "Gemini:"}</p>{m.texto.split("\n\n").map((p, j) => <p key={j}>{p}</p>)}</div>
          {m.papel === "assistente" && <BotaoOuvir texto={m.texto} className="cz-ouvir" />}
        </li>)}
        {pensando && <>
          <li className="cz-msg cz-voce"><div className="cz-balao"><p>{pendente}</p></div></li>
          <li className="cz-msg cz-ia"><div className="cz-balao"><span className="typing" aria-hidden="true"><i/><i/><i/></span><span className="sr">Gemini está preparando a resposta…</span></div></li>
        </>}
      </ol>
    </div>
    <form className="cz-form" onSubmit={enviar}>
      {confirmarNova && <div className="fe-confirma cz-confirma" role="alert">
        <p>Começar uma nova conversa com o Gemini? O histórico temporário será apagado.</p>
        <button type="button" className="btn btn-p btn-sm" disabled={pensando} onClick={onConfirmarNova}>Sim, começar de novo</button>
        <button type="button" className="btn-l" onClick={onCancelarNova}>Não, continuar esta</button>
      </div>}
      {erro && <p className="cz-gemini-erro" role="alert">{erro} A mensagem continua no campo; você pode tentar novamente.</p>}
      <div className="cz-escrever">
        <label htmlFor="cz-campo-gemini" className="sr">Mensagem fictícia para o Gemini</label>
        <div className="cz-campo">
          <textarea id="cz-campo-gemini" rows={2} value={rascunho} maxLength={1500} disabled={pensando}
            placeholder="Escreva uma pergunta ou uma história fictícia…" onChange={e => setRascunho(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) enviar(e); }} />
        </div>
        <button type="submit" className="cz-enviar" disabled={pensando || !autorizo || status !== "pronto" || !rascunho.trim()}><Icone nome="enviar" tam={22}/><span className="sr">Enviar ao Gemini</span></button>
      </div>
      <p className="cz-gemini-nota">{rascunho.length}/1500 caracteres</p>
    </form>
  </>;
}
