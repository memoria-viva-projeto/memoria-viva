<div align="center" id="readme-top">

<img src="../public/marca/logo.svg" height="90" alt="Memória Viva"/>

### Front-end

Site público (landing) e área logada do Memória Viva.

<br/>

[![React](https://img.shields.io/badge/React_18-B85D3B?style=for-the-badge&logo=react&logoColor=F5DF8D&labelColor=1E375A)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite_5-B85D3B?style=for-the-badge&logo=vite&logoColor=F5DF8D&labelColor=1E375A)](https://vitejs.dev)
[![CSS](https://img.shields.io/badge/CSS_puro-F5DF8D?style=for-the-badge&logo=css3&logoColor=1E375A&labelColor=1E375A)](https://developer.mozilla.org/docs/Web/CSS)

</div>

---

## Índice

- [Visão geral](#visão-geral)
- [Onde fica](#onde-fica)
- [Tecnologias](#tecnologias)
- [Como rodar](#como-rodar)
- [Estrutura](#estrutura)
- [Páginas](#páginas)
- [Comunicação com a API](#comunicação-com-a-api)
- [Identidade visual e acessibilidade](#identidade-visual-e-acessibilidade)
- [Build e publicação](#build-e-publicação)
- [Outras partes do projeto](#outras-partes-do-projeto)

---

## Visão geral

O front-end é uma aplicação React de página única (SPA) com duas áreas:

| Área | O que tem |
|---|---|
| **Landing** | Página pública de apresentação: o que é o Memória Viva, como funciona e como começar |
| **Área logada** | Onde a família guarda e revê as memórias: acervo pessoal e acervos das famílias, álbuns, feed da família, árvore, linha da vida, chat com IA, perfil, convites, planos e ajustes |

Sem login, a página `/conta` abre uma **demonstração** com o acervo de exemplo da Maria, para quem quer conhecer o produto antes de criar a conta.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Onde fica

O front-end divide a pasta `memoria-viva/` com o back-end, porque os dois usam o mesmo `package.json`. Os arquivos que são só dele:

| Caminho | Conteúdo |
|---|---|
| [`memoria-viva/src/`](.) | Código da aplicação (esta pasta) |
| [`memoria-viva/public/`](../public) | Imagens, logo e favicons, servidos como estão |
| [`memoria-viva/index.html`](../index.html) | Página base carregada pelo Vite |
| [`memoria-viva/vite.config.js`](../vite.config.js) | Configuração do build e do proxy de `/api` no desenvolvimento |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Tecnologias

| Item | Uso |
|---|---|
| React 18 | Interface em componentes |
| Vite 5 | Servidor de desenvolvimento e build de produção |
| CSS puro | Estilos com variáveis (tokens) no `:root`, sem framework de CSS |
| Google Fonts | Montserrat (títulos), Open Sans (texto) e Nanum Pen Script (notas manuscritas) |

O projeto não usa outras bibliotecas no front-end: rotas, chamadas à API e estado são feitos com React e JavaScript puros.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Como rodar

**Pré-requisito:** Node.js 22.9 ou mais novo. Os comandos rodam na pasta `memoria-viva/`.

```sh
npm install
npm run dev        # site em http://localhost:5173
```

Para as telas que salvam e buscam dados de verdade (login, memórias, família), a API também precisa estar ligada, em outro terminal. O Vite repassa automaticamente toda chamada a `/api` para ela:

```sh
npm run api        # API em http://localhost:3001
```

A configuração da API e do banco está no [README do back-end](../server/README.md) e no [README do banco de dados](../db/README.md).

| Comando | O que faz |
|---|---|
| `npm run dev` | Front-end em modo desenvolvimento, com `/api` repassado para a API |
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm run preview` | Serve o `dist/` localmente para conferir o build |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Estrutura

O `App.jsx` decide o que mostrar pelo endereço. As telas nunca chamam a API diretamente: tudo passa pelo `api.js`.

```mermaid
flowchart TB
    M["main.jsx"] --> APP{"App.jsx<br/>escolhe pelo endereço"}

    APP -- "/" --> L["Landing<br/>Header, Hero, Pelicula,<br/>ComoFunciona, Numero,<br/>Comecar, Rodape"]
    APP -- "/entrar" --> E["Entrar"]
    APP -- "/cadastro" --> C["CriarConta"]
    APP -- "/conta/*" --> CT["Conta<br/>navegação e sessão"]

    CT --> T1["Início, feed<br/>e Pergunta do dia"]
    CT --> T2["Meus acervos e<br/>linha da vida"]
    CT --> T3["Guardar e publicar<br/>em famílias"]
    CT --> T4["Família, árvore<br/>e convites"]
    CT --> T5["Conversar<br/>chat com IA"]
    CT --> T6["Perfil, ajustes<br/>e planos"]

    E & C & T1 & T2 & T3 & T4 & T5 & T6 --> API["api.js"]
    API -- "fetch /api/..." --> SRV[("API<br/>back-end")]
    CT -. "sem login" .-> DEMO["Demonstração<br/>acervo da Maria<br/>src/dados/"]
```

```
src/
  main.jsx               ponto de entrada
  App.jsx                escolhe a página pelo endereço e define a ordem das seções da landing
  api.js                 única porta de saída para a API (fetch em /api e envio de arquivos com progresso)
  azulejaria.js          gerador dos azulejos da identidade visual
  styles.css             tokens de cor e tipografia (:root) e estilos gerais
  conta.css              estilos da área logada
  memorias.css           acervo, memórias e álbuns
  familia.css            família, árvore e convites
  guardar.css            fluxo de guardar uma memória
  planos.css             tela de planos
  components/            seções da landing (Header, Hero, Pelicula, ComoFunciona, Numero, Comecar, Rodape)
  components/conta/      telas e componentes da área logada
  dados/                 dados da demonstração (acervo da Maria)
```

| Quero mudar... | Arquivo |
|---|---|
| A ordem das seções da landing | `src/App.jsx` |
| Uma seção da landing | `src/components/NomeDaSecao.jsx` |
| Uma tela da área logada | `src/components/conta/` |
| Cores, fontes e espaçamentos | `src/styles.css` |
| Uma chamada à API | `src/api.js` |
| Fotos e logo | `public/img/` e `public/marca/` |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Páginas

O site usa rotas no navegador. Todo endereço que não for `/api` nem um arquivo existente deve devolver o `index.html`.

| Endereço | Página |
|---|---|
| `/` | Landing |
| `/entrar` | Login |
| `/cadastro` | Criação de conta (aceita código de convite da família) |
| `/conta` | Início da área logada (ou a demonstração, sem login) |
| `/conta/acervos` | Meus acervos: o pessoal e os das famílias em que a pessoa entrou |
| `/conta/historia` | Acervo e linha da vida |
| `/conta/guardar/...` | Guardar uma foto ou um álbum |
| `/conta/memoria/<id>` | Uma memória aberta |
| `/conta/familia/...` e `/conta/familias/<id>` | Família, membros e convites |
| `/conta/arvore` | Árvore da família |
| `/conta/perfil` | Perfil da pessoa |
| `/conta/planos` | Plano da conta, uso do espaço e troca de plano |
| `/conta/conversar` | Conversa com a IA: cada resposta tenta o Gemini (na demonstração, com as memórias da Maria; na conta real, com a autorização da pessoa) e, se ele não responder, usa a resposta pronta montada a partir do acervo |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Comunicação com a API

- Toda chamada passa por [`api.js`](api.js), sempre no caminho relativo `/api/...`.
- A sessão fica num cookie `HttpOnly` criado pela API. Por isso **front-end e API precisam estar no mesmo domínio**: em desenvolvimento, o proxy do Vite cuida disso; em produção, a Vercel repassa `/api` para a API no Render.
- O front-end não usa variáveis de ambiente: nada de chave ou senha vai para o navegador.
- Os erros da API chegam sempre no formato `{ "erro": { "codigo", "mensagem", "campos"? } }`, com uma mensagem pronta para mostrar à pessoa.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Identidade visual e acessibilidade

- **Cores:** sempre pelas variáveis do `:root` em `styles.css`. Urucum para a marca, Gema para alegria, Anil para texto forte e fundos escuros, Turquesa para recursos de inteligência artificial e Papel para o fundo.
- **Logo:** `public/marca/logo.svg` em fundo claro e `logo-fundo-escuro.svg` em fundo escuro, sempre sem caixa atrás. O kit completo da marca fica em `design/marca/` e não vai para o site.
- **Público de 17 a 80+ anos:** letra grande, linguagem do dia a dia e botões amplos.
- **Ajustes de acessibilidade** na própria conta: tamanho do texto, tema claro ou escuro, alto contraste e redução de movimento (respeitando também o `prefers-reduced-motion` do sistema).
- **Responsivo:** as telas são conferidas em 390 px, 768 px e 1440 px.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Build e publicação

```sh
npm run build      # gera dist/ com arquivos estáticos
```

O `dist/` é publicado na Vercel. O [`vercel.json`](../vercel.json) repassa `/api` para a API e manda os outros endereços para o `index.html`, para as rotas do navegador funcionarem ao abrir um endereço direto. A publicação completa está no [guia de instalação e produção](../README.md#produção).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Outras partes do projeto

| Parte | Pasta | Documentação |
|---|---|---|
| Visão geral do projeto | raiz | [README principal](../../README.md) |
| Back-end (API) | `memoria-viva/server/` | [README do back-end](../server/README.md) |
| Banco de dados | `memoria-viva/db/` | [README do banco de dados](../db/README.md) |
| Instalação e produção | `memoria-viva/` | [Guia de instalação e produção](../README.md) |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

<div align="center">

<br/>

Parte do projeto **Memória Viva**

</div>
