import Icone from "./Icone.jsx";
import { Link, ROTAS } from "./rotas.jsx";

// [id, texto no computador, texto no celular, ícone, tela]; sem tela = aviso de próxima etapa
const ITENS = [
  ["inicio", "Início", "Início", "inicio", ROTAS.inicio],
  ["memorias", "Minhas memórias", "Memórias", "memorias", ROTAS.historia],
  ["familia", "Meus acervos", "Acervos", "familia", ROTAS.acervos],
  ["conversar", "Conversar", "Conversar", "conversar", ROTAS.conversar],
  ["arvore", "Minha árvore", "Árvore", "planta", ROTAS.arvore],
  // no celular, Planos fica no Perfil (a barra de baixo só tem 5 lugares)
  ["planos", "Planos", "Planos", "estrela", ROTAS.planos],
];

// "Minhas memórias" fica marcada também ao ver uma memória guardada
const ativa = (rota, tela) => rota === tela || (tela === ROTAS.historia && rota.startsWith(`${ROTAS.memoria}/`))
  || (tela === ROTAS.acervos && (rota.startsWith(ROTAS.familia) || rota === ROTAS.acervos));

function Item({ item: [, longo, curto, icone, tela], usarCurto, rota, onAviso, className }) {
  const rotulo = usarCurto ? curto : longo;
  const dica = { "data-dica": longo };
  if (tela) {
    return (
      <Link className={className} para={tela} aria-current={ativa(rota, tela) ? "page" : undefined} {...dica}>
        <Icone nome={icone} /><span>{rotulo}</span>
      </Link>
    );
  }
  return (
    <button type="button" className={className} onClick={() => onAviso()} {...dica}>
      <Icone nome={icone} /><span>{rotulo}</span>
    </button>
  );
}

/**
 * Celular: topo baixinho (logo e Ajuda) + barra fixa embaixo, com a foto da pessoa abrindo o perfil.
 * Computador: menu lateral fixo à esquerda, com os mesmos destinos.
 */
export default function Navegacao({ rota, perfil, onAviso, onAbrirAjuda, onAbrirAjustes, onSair, recolhida = false, onAlternar }) {
  const noPerfil = rota.startsWith(ROTAS.perfil);
  const guardando = rota.startsWith(ROTAS.guardar);

  return (
    <>
      {/* ---- celular ---- */}
      <header className="c-topo-nav">
        <div className="c-wrap c-nav">
          <Link className="c-marca" para={ROTAS.inicio} aria-label="Memória Viva, início">
            <img className="marca-clara" src="/marca/logo.svg" width="600" height="307" alt="" />
            <img className="marca-escura" src="/marca/logo-fundo-escuro.svg" width="600" height="307" alt="" />
          </Link>
          <button type="button" className="c-ajuda-bt" onClick={onAbrirAjuda} aria-haspopup="dialog">
            <Icone nome="ajuda" />Ajuda
          </button>
        </div>
      </header>

      <nav className="c-baixo" aria-label="Principal">
        <Item item={ITENS[0]} usarCurto rota={rota} onAviso={onAviso} className="c-baixo-it" />
        <Item item={ITENS[1]} usarCurto rota={rota} onAviso={onAviso} className="c-baixo-it" />
        <Link className="c-baixo-it c-baixo-guardar" para={ROTAS.guardar} aria-current={guardando ? "page" : undefined}>
          <span className="c-baixo-mais"><Icone nome="mais" tam={30} /></span>
          <span>Guardar</span>
        </Link>
        {/* no celular cabem 5: Conversar fica embaixo de cada memória (no computador, também no menu) */}
        <Item item={ITENS[2]} usarCurto rota={rota} onAviso={onAviso} className="c-baixo-it" />
        <Link className="c-baixo-it" para={ROTAS.perfil} aria-current={noPerfil ? "page" : undefined}>
          <img className="c-nav-foto" src={perfil.foto} alt="" /><span>Perfil</span>
        </Link>
      </nav>

      {/* ---- computador ---- */}
      <aside className="c-lado">
        <button type="button" className="c-lado-alternar" onClick={onAlternar} aria-expanded={!recolhida}
          aria-label={recolhida ? "Expandir menu" : "Recolher menu"} data-dica={recolhida ? "Expandir menu" : "Recolher menu"}>
          <Icone nome="voltar" tam={20} />
        </button>
        {/* a barra lateral é sempre escura (Anil): versão oficial para fundo escuro, sem cartão */}
        <Link className="c-marca c-lado-marca" para={ROTAS.inicio} aria-label="Memória Viva, início">
          <img src="/marca/logo-fundo-escuro.svg" width="600" height="307" alt="" />
        </Link>
        {/* menu recolhido: só o símbolo (a polaroid), que continua legível em 36 px */}
        <Link className="c-lado-simbolo" para={ROTAS.inicio} aria-label="Memória Viva, início" data-dica="Início">
          <img src="/marca/simbolo-branco.svg" width="36" height="36" alt="" />
        </Link>

        <nav className="c-lado-menu" aria-label="Principal">
          {ITENS.map((it) => (
            <Item key={it[0]} item={it} rota={rota} onAviso={onAviso} className="c-lado-it" />
          ))}
          <Link className="c-lado-it" para={ROTAS.perfil} aria-current={noPerfil ? "page" : undefined} data-dica="Seu perfil">
            <img className="c-nav-foto" src={perfil.foto} alt="" /><span>Seu perfil</span>
          </Link>
        </nav>

        <Link className="btn btn-p c-lado-guardar" para={ROTAS.guardar} aria-current={guardando ? "page" : undefined} data-dica="Guardar memória">
          <Icone nome="mais" /><span>Guardar memória</span>
        </Link>

        <div className="c-lado-pe">
          <button type="button" className="c-lado-it" onClick={onAbrirAjuda} aria-haspopup="dialog" data-dica="Ajuda">
            <Icone nome="ajuda" /><span>Ajuda</span>
          </button>
          <button type="button" className="c-lado-it" onClick={onAbrirAjustes} aria-haspopup="dialog" data-dica="Ajustes">
            <Icone nome="ajustes" /><span>Ajustes</span>
          </button>
          {onSair && (
            <button type="button" className="c-lado-it" onClick={onSair}>
              <Icone nome="sair" /><span>{perfil.demonstracao ? "Sair da demonstração" : "Sair da conta"}</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
