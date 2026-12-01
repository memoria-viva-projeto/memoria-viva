import { useEffect, useState } from "react";
import { useAcervos, ResumoAcervo } from "./Acervos.jsx";
import Arvore from "./Arvore.jsx";
import { EU } from "./familia.js";
import FeedFamilia from "./FeedFamilia.jsx";
import Icone from "./Icone.jsx";
import MemoriaServidor from "./MemoriaServidor.jsx";
import { TileGuardada } from "./CartaoGuardada.jsx";
import { Link, ROTAS } from "./rotas.jsx";
import { abrirFamiliaDeOutro, familiasComoMembro, sairDaFamilia } from "./convitesServidor.js";

/**
 * A família de outra pessoa, para quem entrou pelo código (/conta/familias/<id>): só para ver.
 * As memórias e a árvore vêm do servidor; guardar, mudar e apagar continuam com a dona.
 * idMemoria: abre uma memória dessa família (/conta/familias/<id>/memoria/<srv-n>).
 */
export default function FamiliaMembro({ idFamilia, idMemoria, ir, onAviso }) {
  const {dados:planos}=useAcervos();
  const f = familiasComoMembro().find((x) => String(x.id) === String(idFamilia));
  const [selecionada,setSelecionada]=useState(null);
  const [dados, setDados] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [erroSaida, setErroSaida] = useState("");
  const sair = async () => {
    setSaindo(true); setErroSaida("");
    try { await sairDaFamilia(idFamilia); ir(ROTAS.acervos); onAviso("Você saiu da família. Seu acervo pessoal continua salvo."); }
    catch (e) { setErroSaida(e.message || "Não deu para sair agora. Tente de novo."); setSaindo(false); }
  };

  useEffect(() => {
    if (!f) return;
    let vale = true;
    setFalhou(false);
    abrirFamiliaDeOutro(f.id).then((d) => vale && setDados(d)).catch(() => vale && setFalhou(true));
    return () => { vale = false; };
  }, [idFamilia, tentativa]);

  if (!f) {
    return (
      <div className="c-wrap fm">
        <Link className="btn-l hs-voltar" para={ROTAS.acervos}><Icone nome="voltar" />Meus acervos</Link>
        <h1 className="fm-titulo" tabIndex={-1}>Não encontramos esta família na sua conta</h1>
        <p>Pode ser que você tenha saído dela, ou que o endereço esteja errado.</p>
      </div>
    );
  }

  const aqui = `${ROTAS.familias}/${f.id}`;
  if (idMemoria) {
    return <MemoriaServidor id={idMemoria} guardadas={dados?.memorias || []} carregou={Boolean(dados) || falhou} falhaServidor={falhou}
      somenteLer voltarPara={[aqui, f.nome]} />;
  }

  const eu = dados?.pessoas.find(p=>p.voce);
  const idDe = n => n === eu?.id ? EU : `familiar-${n}`;
  const ids = new Set(dados?.pessoas.map(p=>p.id)||[]);
  const arvore = dados && eu ? {eu,pessoas:dados.pessoas.filter(p=>!p.voce).map(p=>({...p,id:idDe(p.id)})),lacos:dados.lacos.filter(l=>ids.has(l.de)&&ids.has(l.para)).map(l=>({...l,de:idDe(l.de),para:idDe(l.para)}))} : null;
  const dona = dados?.pessoas.find((p) => p.papel === "dona");
  return (
    <div className="c-wrap fm">
      <Link className="btn-l hs-voltar" para={ROTAS.acervos}><Icone nome="voltar" />Meus acervos</Link>
      <header className="fm-capa-txt">
        <p className="mao fm-mao">você faz parte</p>
        <h1 className="fm-titulo" tabIndex={-1}>{f.nome}</h1>
        <p className="fm-conta">
          Você entrou com o código de convite. Aqui você vê as memórias compartilhadas, curte, comenta, registra sua presença, reporta publicações e vê a árvore desta família;
          Você também pode publicar suas próprias memórias neste acervo. A administração pertence a {dona ? dona.nome || dona.nomeCompleto : "quem criou a família"}.
        </p>
        <ResumoAcervo a={planos?.acervos.find(a=>String(a.id)===String(idFamilia))}/>
        <div className="ac-acoes">{planos?.acervos.find(a=>String(a.id)===String(idFamilia))?.podePublicar && <><Link className="btn btn-p" para={ROTAS.guardar+`/foto?familia=${idFamilia}`}>Publicar foto</Link><Link className="btn btn-s" para={ROTAS.guardar+`/album?familia=${idFamilia}`}>Publicar álbum</Link></>}</div>
        <button type="button" className="btn btn-s" onClick={() => setConfirmarSaida(true)}><Icone nome="sair" />Sair da família</button>
        {confirmarSaida && <div className="fe-confirma" role="alert">
          <p>Você perderá o acesso a esta família e liberará sua vaga. Seu próprio acervo e as outras famílias não serão afetados. Publicações já feitas nesta família continuam lá. Quer sair?</p>
          <button type="button" className="btn btn-p" disabled={saindo} onClick={sair}>{saindo ? "Saindo…" : "Sim, sair da família"}</button>
          <button type="button" className="btn-l" disabled={saindo} onClick={() => setConfirmarSaida(false)}>Cancelar</button>
        </div>}
        {erroSaida && <p className="ed-erro" role="alert">{erroSaida}</p>}
      </header>

      {falhou && (
        <div className="fm-demora" role="alert">
          <p>Não deu para abrir esta família agora. Confira a internet e tente de novo.</p>
          <button type="button" className="btn btn-p" onClick={() => setTentativa((n) => n + 1)}><Icone nome="trocar" />Tentar de novo</button>
        </div>
      )}
      {!dados && !falhou && <p role="status">Abrindo…</p>}

      {dados && (
        <>
          <FeedFamilia completo idFamilia={idFamilia}/>
          <section className="fm-previa" aria-labelledby="fmb-m-t">
            <h2 id="fmb-m-t" className="c-h2">Memórias da família</h2>
            {dados.memorias.length ? (
              <ul className="hp-grade hp-todas">
                {dados.memorias.map((m) => <li key={m.id}><TileGuardada m={m} para={`${aqui}/memoria/${m.id}`} /></li>)}
              </ul>
            ) : <p className="ed-dica">Esta família ainda não guardou memórias por aqui.</p>}
          </section>

          <section className="fm-previa" aria-labelledby="fmb-p-t">
            <h2 id="fmb-p-t" className="c-h2">Quem está na árvore</h2>
            {arvore && <Arvore f={arvore} mostrar={new Set([EU,...arvore.pessoas.map(p=>p.id)])} somenteLer selecionada={selecionada} onSelecionar={setSelecionada}/>}
            <ul className="chips">
              {dados.pessoas.map((p) => (
                <li key={p.id}>{p.nome || p.nomeCompleto || "Sem nome"}{p.voce ? " (você)" : ""}</li>
              ))}
            </ul>
            {dados.lacos?.length>0 && <ul className="ac-lacos">{dados.lacos.map(l=><li key={l.id}>{dados.pessoas.find(p=>p.id===l.de)?.nome || "Familiar"} — {l.rotulo || ({pai:"pai/mãe e filho(a)",conjuge:"casal",irmao:"irmãos"}[l.tipo]) || l.tipo} — {dados.pessoas.find(p=>p.id===l.para)?.nome || "Familiar"}</li>)}</ul>}
          </section>
        </>
      )}
    </div>
  );
}
