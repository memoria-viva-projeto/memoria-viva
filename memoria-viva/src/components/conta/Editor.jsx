import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import Icone from "./Icone.jsx";
import { erroData } from "./campos.jsx";
import { pessoasDe, sugestoesPessoas } from "./pessoas.jsx";
import { useArquivos } from "./arquivos.jsx";
import { PASSOS_ALBUM, PASSOS_FOTO, VitrineFotos } from "./EditorFotos.jsx";
import { Navegar, ROTAS } from "./rotas.jsx";
import { confete } from "./efeitos.js";
import { useAcervos } from "./Acervos.jsx";
import { SelecionarFamilias, publicarEmFamilias } from "./PublicarEmFamilias.jsx";
import { pessoa } from "../../dados/conta.js";
import {
  TIPOS, apagarRascunho, lerRascunho, limparArquivos, novaChave, novaMemoria, pedirPermanencia, resumo,
  salvarMemoria, salvarRascunho, textoQuando, tituloDe,
} from "./guardados.js";
import { atualizarNoServidor, guardarNoServidor, subirArquivos, vaiAoServidor } from "./memoriasServidor.js";

const PASSOS = { foto: PASSOS_FOTO, album: PASSOS_ALBUM };
const VITRINES = { foto: VitrineFotos, album: VitrineFotos };
const FINAL = { id: "pronto", titulo: "Pronto para guardar?" };

/** O mínimo para guardar: o conteúdo em si. Título e história podem vir depois. */
function falta(m) {
  if (m.tipo === "foto" && !m.itens.some((it) => it.tipo === "foto")) return ["foto", "Escolha a foto primeiro."];
  if (m.tipo === "album" && !m.itens.length) return ["fotos", "Escolha as fotos primeiro."];
  if (erroData(m.data)) return ["historia", erroData(m.data)];
  return null;
}

/** O que ainda dá para contar depois (sem cobrar: é só um lembrete). */
function paraDepois(m) {
  const f = [];
  if (!m.titulo.trim()) f.push("um nome");
  if (!m.descricao) f.push("a história");
  if (!textoQuando(m)) f.push("quando foi");
  if (!pessoasDe(m).length) f.push("quem aparece");
  return f;
}

/** Última etapa: como a memória vai aparecer na história, e o botão de guardar. */
function Pronto({ m, onGuardar, guardando, envio, onEditar }) {
  const Vitrine = VITRINES[m.tipo];
  const pessoas = pessoasDe(m);
  const meta = [textoQuando(m), m.lugar].filter(Boolean).join(" · ");
  const depois = paraDepois(m);
  const fotos = m.itens.filter((it) => it.tipo === "foto" && !it.anexo);
  return (
    <div className="pv">
      <div className="pv-midia"><Vitrine m={m} /></div>
      <div className="pv-txt">
        <span className="mv-tipo"><Icone nome={TIPOS[m.tipo].icone} tam={20} />{resumo(m)}</span>
        <p className="pv-titulo">{tituloDe(m)}</p>
        {meta && <p className="mv-meta">{meta}</p>}
        {m.descricao && <p className="pv-desc">{m.descricao}</p>}
        {pessoas.length > 0 && <p className="pv-pessoas"><Icone nome="marcar" tam={18} />Com {pessoas.map((p) => pessoa(p).nome).join(", ")}</p>}
        {m.tipo === "album" && <p className="ed-dica">{fotos.filter((it) => it.legenda).length} com legenda · {fotos.filter((it) => it.marcas.length).length} com pessoas marcadas</p>}
        {depois.length > 0 && <p className="pv-depois">Se quiser, dá para contar {depois.join(", ").replace(/, ([^,]*)$/, " e $1")} outro dia.</p>}
        {envio && (
          <div className="ea-proc" role="status">
            <span>
              Enviando {envio.total === 1 ? "o arquivo" : `${Math.min(envio.feitos + 1, envio.total)} de ${envio.total} arquivos`}… {Math.round(envio.fracao * 100)}%
            </span>
            <progress max={100} value={Math.round(envio.fracao * 100)} />
          </div>
        )}
        <button type="button" className="btn btn-p pv-guardar" onClick={onGuardar} disabled={guardando}>
          <Icone nome="certo" />{envio ? "Enviando…" : guardando ? "Guardando…" : "Guardar memória"}
        </button>
        <button type="button" className="btn-l" onClick={onEditar}><Icone nome="voltar" />Voltar para editar</button>
      </div>
    </div>
  );
}

/**
 * Criar (ou completar) uma memória numa janela de etapas curtas, como a criação de uma publicação:
 * Voltar à esquerda, Avançar (ou Pular) à direita. Tudo fica salvo a cada mudança; nada além do
 * conteúdo é obrigatório.
 */
export default function Editor({ tipo, editarId, guardadas, carregou, onGuardada, onAviso }) {
  const ir = useContext(Navegar);
  const {dados: acervos, erro: erroAcervos}=useAcervos();
  const [destinoInicial]=useState(()=>Number(new URLSearchParams(window.location.search).get("familia"))||null);
  const [destinos,setDestinos]=useState(()=>destinoInicial?[destinoInicial]:[]);
  const [chave] = useState(() => (editarId ? `editar-${editarId}` : new URLSearchParams(window.location.search).get("rascunho") || novaChave()));
  const passos = [...PASSOS[tipo], FINAL];
  const passoDaURL = () => Math.max(0, passos.findIndex((p) => p.id === new URLSearchParams(window.location.search).get("passo")));

  const [m, setM] = useState(null);
  const [i, setI] = useState(passoDaURL);
  const [salvo, setSalvo] = useState("");
  const [erro, setErro] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [envio, setEnvio] = useState(null); // { feitos, total, fracao } enquanto as fotos sobem para o servidor
  const [falhaBanco, setFalhaBanco] = useState("");
  const mudou = useRef(false);
  const ocupado = useRef(false);
  const janela = useRef(null);
  const corpo = useRef(null);
  const titulo = useRef(null);

  const mudar = (fn) => {
    mudou.current = true;
    setErro("");
    setM((x) => (typeof fn === "function" ? fn(x) : { ...x, ...fn }));
  };
  const arquivos = useArquivos(mudar);

  // o endereço sempre aponta para este rascunho (recarregar a página volta para ele)
  const endereco = (n) => {
    const q = new URLSearchParams(editarId ? { editar: editarId } : { rascunho: chave });
    if (destinoInicial) q.set("familia",String(destinoInicial));
    if (n > 0) q.set("passo", passos[n].id);
    return `${window.location.pathname}?${q}`;
  };
  useEffect(() => { window.history.replaceState(window.history.state, "", endereco(i)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // abrir: o rascunho, a memória já guardada, ou uma nova
  useEffect(() => {
    if (!carregou) return;
    lerRascunho(chave).then((r) => {
      const salva = editarId && guardadas.find((g) => g.id === editarId);
      if (r) { if (Array.isArray(r.m.destinosFamilias)) setDestinos(r.m.destinosFamilias); setM({ ...r.m, visibilidade: r.m.visibilidade ?? (salva?.visibilidade || "so_eu") }); }
      else if (salva) setM(structuredClone(salva));
      else if (editarId) setFalhaBanco("Não encontramos esta memória neste aparelho.");
      else setM({ ...novaMemoria(tipo), id: chave.replace(/^novo-/, "mem-") });
    }).catch(() => setFalhaBanco("Este navegador não deixou guardar arquivos. Tente fora da janela anônima, ou em outro navegador."));
  }, [carregou]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!m || !mudou.current) return;
    setSalvo("salvando");
    salvarRascunho(chave, { ...m, destinosFamilias: destinos }, passos[i].id).then(() => setSalvo("salvo")).catch(() => setSalvo("erro"));
  }, [m, i, destinos]); // eslint-disable-line react-hooks/exhaustive-deps

  // a janela: modal de verdade (o resto da página fica inacessível enquanto ela está aberta)
  useLayoutEffect(() => {
    const d = janela.current;
    if (d && !d.open) d.showModal();
    document.documentElement.classList.add("cr-aberta");
    return () => document.documentElement.classList.remove("cr-aberta");
  }, []);

  useEffect(() => {
    const voltou = () => setI(passoDaURL());
    window.addEventListener("popstate", voltou);
    return () => window.removeEventListener("popstate", voltou);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    corpo.current?.scrollTo(0, 0);
    titulo.current?.focus({ preventScroll: true });
  }, [i]);

  const irPara = (n) => {
    setErro("");
    window.history.pushState(window.history.state, "", endereco(n));
    setI(n);
  };

  const sair = () => {
    const tinha = !editarId && m && (m.itens.length || m.titulo || m.descricao || Object.values(m.extra).some(Boolean));
    ir(editarId ? `${ROTAS.memoria}/${editarId}` : ROTAS.guardar);
    if (tinha) onAviso("Ficou salvo como rascunho. Continue quando quiser.");
  };

  const guardar = async (e) => {
    const f = falta(m);
    if (f) {
      const n = passos.findIndex((p) => p.id === f[0]);
      if (n >= 0 && n !== i) irPara(n);
      setErro(f[1]);
      return;
    }
    const botao = e?.currentTarget;
    if (ocupado.current) return; // dois cliques seguidos (mesmo antes da tela atualizar) guardam uma vez só
    ocupado.current = true;
    setGuardando(true);
    const agora = new Date().toISOString();
    const final = { ...m, titulo: m.titulo.trim(), criadaEm: m.criadaEm || agora, atualizadaEm: agora, origem: { tipo: "maria" }, status: "confirmada" };
    // conta com login: a memória vai para o servidor (nova ou já guardada lá), com as fotos; na demonstração, fica neste navegador
    const noServidor = Boolean(m.servidor) || (!editarId && vaiAoServidor(m.tipo));
    try {
      // primeiro as fotos (com o andamento); depois a memória, já apontando para eles
      const pronta = noServidor ? await subirArquivos(final, setEnvio) : final;
      setEnvio(null);
      const guardada = m.servidor ? await atualizarNoServidor(pronta)
        : noServidor ? await guardarNoServidor(pronta)
        : (await salvarMemoria(final), final);
      // A origem já está salva. Se o compartilhamento falhar, não repete o upload:
      // abre a memória e oferece nova tentativa pelo painel de publicação.
      let falhaPublicacao = null;
      if (noServidor && destinos.length) {
        try { await publicarEmFamilias(guardada,destinos); }
        catch(e) { falhaPublicacao=e; }
      }
      await apagarRascunho(chave).catch(()=>{});
      limparArquivos();
      if (!noServidor) pedirPermanencia();
      confete(botao);
      onGuardada(guardada);
      ir(`${ROTAS.memoria}/${guardada.id}`);
      onAviso(falhaPublicacao ? `Memória guardada. Não foi publicada nas outras famílias: ${falhaPublicacao.message}. Tente novamente no painel da memória.` : destinos.length ? "Memória guardada e publicada nas famílias selecionadas." : editarId ? "Pronto, as mudanças foram guardadas." : `“${tituloDe(guardada)}” foi guardada na sua história.`);
    } catch (falha) {
      // nada foi dado como guardado: o rascunho continua inteiro neste aparelho para tentar de novo
      setEnvio(null);
      setErro(noServidor
        ? (falha?.codigo === "CONFLITO_EDICAO" ? falha.message
          : Object.values(falha?.campos || {})[0] || falha?.message || "Não deu para guardar agora. Tente de novo em instantes.")
        : "Não deu para guardar neste aparelho. O espaço pode ter acabado.");
      setGuardando(false);
      ocupado.current = false;
    }
  };

  const passo = passos[i];
  const tituloPasso = m && typeof passo.titulo === "function" ? passo.titulo(m) : typeof passo.titulo === "function" ? passo.titulo({ itens: [], extra: {} }) : passo.titulo;
  const ultimo = i === passos.length - 1;
  const avancar = () => {
    if (arquivos.proc) return;
    if (passo.essencial && !passo.feito(m)) { setErro(falta(m)?.[1] || "Escolha primeiro o que vai guardar."); return; }
    irPara(i + 1);
  };
  const rotuloAvancar = passo.feito && m && !passo.feito(m) && !passo.essencial ? "Pular" : "Avançar";
  const Vitrine = VITRINES[tipo];

  return (
    <dialog ref={janela} className={`cr cr-${tipo}`} aria-labelledby="cr-titulo"
      onCancel={(e) => { e.preventDefault(); sair(); }}>
      <header className="cr-cab">
        {i === 0
          ? <button type="button" className="cr-nav" onClick={sair}><Icone nome="voltar" /><span>Voltar</span></button>
          : <button type="button" className="cr-nav" onClick={() => irPara(i - 1)}><Icone nome="voltar" /><span>Voltar</span></button>}
        <p className="cr-parte">
          <span className="sr">{TIPOS[tipo].nome}: </span>{i + 1} de {passos.length}
        </p>
        {ultimo
          ? <button type="button" className="cr-avancar" onClick={guardar} disabled={guardando || !m}><span>Guardar</span><Icone nome="certo" /></button>
          : <button type="button" className={`cr-avancar${rotuloAvancar === "Pular" ? " cr-pular" : ""}`} onClick={avancar} disabled={!m || !!arquivos.proc}>
              <span>{rotuloAvancar === "Pular" ? "Pular por enquanto" : "Avançar"}</span><Icone nome="seguir" />
            </button>}
      </header>
      <ol className="cr-progresso" aria-hidden="true">
        {passos.map((p, k) => <li key={p.id} className={k <= i ? "feito" : undefined} />)}
      </ol>

      <div ref={corpo} className={`cr-corpo${passo.lado && Vitrine && m ? " cr-lado" : ""}`}>
        {!m ? (
          <div className="cr-painel"><h1 id="cr-titulo" ref={titulo} tabIndex={-1} className="cr-h1">{falhaBanco ? "Não deu para abrir" : tituloPasso}</h1><p role="status">{falhaBanco || "Abrindo…"}</p></div>
        ) : (
          <>
            {passo.lado && Vitrine && <div className="cr-midia"><Vitrine m={m} /></div>}
            <div className="cr-painel">
              <h1 id="cr-titulo" ref={titulo} tabIndex={-1} className="cr-h1">{editarId && i === 0 ? `Completar: ${tituloDe(m)}` : tituloPasso}</h1>
              {passo.dica && <p className="cr-dica">{passo.dica}</p>}
              {erro && <p className="ed-erro cr-erro" role="alert">{erro}</p>}
              <fieldset className="mv-visibilidade" disabled={guardando}>
                <legend>Quem pode ver esta memória?</legend>
                <label><input type="radio" name="visibilidade" checked={(m.visibilidade ?? "so_eu") === "so_eu"} onChange={() => mudar({ visibilidade: "so_eu" })} /> <Icone nome="cadeado" tam={18} /> Original privada (só eu)</label>
                <label><input type="radio" name="visibilidade" checked={m.visibilidade === "familia"} onChange={() => mudar({ visibilidade: "familia" })} /> <Icone nome="familia" tam={18} /> Minha família (feed)</label>
                <p className="ed-dica">{m.visibilidade === "familia" ? "Quem tem acesso ao seu acervo familiar poderá ver esta memória. Ela aparece no feed dos planos Família." : "Esta memória não aparece no feed da família. Só você pode acessá-la pela sua conta."}</p>
                {vaiAoServidor(tipo) && !editarId && <SelecionarFamilias dados={acervos} selecionadas={destinos} onChange={v=>{mudou.current=true;setDestinos(v);}}/>}
                {destinoInicial && erroAcervos && <p className="ed-erro">{erroAcervos}</p>}
              </fieldset>
              {ultimo
                ? <Pronto m={m} onGuardar={guardar} guardando={guardando} envio={envio} onEditar={() => irPara(0)} />
                : <passo.Corpo m={m} mudar={mudar} sugestoes={sugestoesPessoas(m, guardadas)} arquivos={arquivos} />}
            </div>
          </>
        )}
      </div>

      <footer className="cr-pe">
        <span className="cr-salvo" aria-live="polite">
          {salvo === "salvando" && "Salvando…"}
          {salvo === "salvo" && <><Icone nome="certo" tam={18} />Salvo<span className="cr-longo"> neste aparelho</span></>}
          {salvo === "erro" && <span className="ed-erro">Não deu para salvar (falta espaço?)</span>}
        </span>
        {m && !ultimo && !falta(m) && (
          <button type="button" className="btn-l cr-ja" onClick={guardar} disabled={guardando}>
            {envio ? `Enviando… ${Math.round(envio.fracao * 100)}%` : <><span className="cr-longo">Já está bom? </span>Guardar agora</>}
          </button>
        )}
      </footer>
    </dialog>
  );
}
