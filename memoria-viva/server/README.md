<div align="center" id="readme-top">

<img src="../public/marca/logo.svg" height="90" alt="Memória Viva"/>

### Back-end

API do Memória Viva: contas, famílias, memórias, fotos, feed, planos e chat com IA.

<br/>

[![Node.js](https://img.shields.io/badge/Node.js_22-B85D3B?style=for-the-badge&logo=nodedotjs&logoColor=F5DF8D&labelColor=1E375A)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express_5-B85D3B?style=for-the-badge&logo=express&logoColor=F5DF8D&labelColor=1E375A)](https://expressjs.com)
[![Testes](https://img.shields.io/badge/Testes-Vitest-F5DF8D?style=for-the-badge&logo=vitest&logoColor=1E375A&labelColor=1E375A)](https://vitest.dev)

</div>

---

## Índice

- [Visão geral](#visão-geral)
- [Onde fica](#onde-fica)
- [Tecnologias](#tecnologias)
- [Como rodar](#como-rodar)
- [Arquitetura](#arquitetura)
- [Endereços da API](#endereços-da-api)
- [Segurança e privacidade](#segurança-e-privacidade)
- [Armazenamento das fotos](#armazenamento-das-fotos)
- [Tarefas automáticas](#tarefas-automáticas)
- [Testes](#testes)
- [Outras partes do projeto](#outras-partes-do-projeto)

---

## Visão geral

A API é um único processo Node.js com Express 5, que atende em `/api` na porta 3001. Ela é a única parte do sistema que fala com o banco de dados, com o armazenamento das fotos e com o Google Gemini: o front-end só conversa com a API, e nenhuma chave chega ao navegador. O lugar dela no sistema está no [diagrama de arquitetura](../../README.md#arquitetura) do README principal.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Onde fica

| Caminho | Conteúdo |
|---|---|
| [`memoria-viva/server/`](.) | Código da API (esta pasta) |
| [`memoria-viva/package.json`](../package.json) | Dependências e scripts, compartilhados com o front-end |
| [`memoria-viva/.env.example`](../.env.example) | Modelo das variáveis de ambiente |
| [`memoria-viva/vitest.config.js`](../vitest.config.js) | Configuração dos testes |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Tecnologias

| Item | Uso |
|---|---|
| Node.js 22.9+ | Ambiente de execução |
| Express 5 | Servidor HTTP e rotas |
| pg (node-postgres) | Conexão com o PostgreSQL 16+, com TLS verificado opcional |
| Zod | Validação dos dados recebidos |
| @node-rs/argon2 | Hash de senha com Argon2id |
| cookie-parser | Leitura do cookie de sessão |
| cors | Origens autorizadas a chamar a API |
| express-rate-limit | Limite de tentativas em login, cadastro e convites |
| @aws-sdk/client-s3 | Armazenamento das fotos em bucket S3 (opcional) |
| Google Gemini (API REST) | Chat com IA, chamado só pelo servidor |
| Vitest + Supertest | Testes automatizados |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Como rodar

**Pré-requisitos:** Node.js 22.9 ou mais novo e PostgreSQL 16+. Os comandos rodam na pasta `memoria-viva/`.

```sh
npm ci
cp .env.example .env.local   # preencha DB_USUARIO e DB_SENHA
npm run db:migrar            # cria o banco e aplica as migrações
npm run api                  # API em http://localhost:3001
```

As variáveis de ambiente estão no [guia de instalação e produção](../README.md#variáveis-de-ambiente).

Para conferir se está no ar: `GET http://localhost:3001/api/saude` responde `{"ok":true,"banco":"conectado"}`.

| Comando | O que faz |
|---|---|
| `npm run api` | API em modo desenvolvimento, reiniciando ao salvar um arquivo |
| `npm start` | Liga a API em produção (é o comando que o Render usa) |
| `npm test` | Testes automatizados (os que precisam de banco são pulados se não houver PostgreSQL) |
| `npm run test:banco` | Todos os testes, exigindo um PostgreSQL disponível |
| `npm run db:apagar-vencidas` | Apaga já as contas cujo prazo de exclusão de 30 dias terminou |
| `npm run db:plano -- email "Família"` | Troca o plano de uma conta (somente em desenvolvimento) |

Os comandos que criam e atualizam o banco estão no [README do banco de dados](../db/README.md). A publicação em produção está no [guia de instalação e produção](../README.md#produção).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Arquitetura

Cada requisição passa pelas mesmas camadas, cada uma com uma responsabilidade:

```mermaid
flowchart LR
    R["Requisição<br/>/api/..."] --> MW["middleware/<br/>sessão: quem está logado?"]
    MW --> RT["rotas/<br/>qual endereço?"]
    RT --> V["validacao/<br/>o dado é válido?"]
    V --> SV["servicos/<br/>a regra permite?"]
    SV --> DD["dados/<br/>SQL com parâmetros"]
    DD --> DB[("PostgreSQL")]
    SV --> AR["armazenamento.js"] --> FS[("Fotos")]
    SV --> GM["integracoes/gemini.js"] --> G(["Google Gemini"])
    V -. "400 DADOS_INVALIDOS" .-> E["erros.js<br/>resposta de erro padrão"]
    SV -. "401 / 404 / 409" .-> E
```

| Pasta / arquivo | Responsabilidade |
|---|---|
| `index.js` | Liga o servidor, agenda as tarefas automáticas e encerra com segurança |
| `app.js` | Monta o Express: CORS, JSON, cookie, sessão, rotas e tratamento de erros |
| `config.js` | Lê e valida as variáveis de ambiente |
| `db.js` | Conexões com o PostgreSQL (sempre em UTC) e transações |
| `erros.js` | Formato único de erro da API |
| `armazenamento.js` | Gravação e leitura das fotos (PostgreSQL, pasta local ou S3) |
| `integracoes/` | Chamada ao Google Gemini, feita só pelo servidor |
| `middleware/` | Sessão: identifica quem está logado e exige login nas rotas protegidas |
| `rotas/` | Endereços da API; apenas chamam a validação e o serviço |
| `validacao/` | Regras de formato com Zod |
| `servicos/` | Regras de negócio e de acesso |
| `dados/` | Todo o SQL, sempre com parâmetros (`?`, convertidos para `$1`, `$2`) |
| `testes/` | Testes automatizados |

Os erros têm sempre o formato `{ "erro": { "codigo", "mensagem", "campos"? } }`.

### Exemplo: guardar uma memória com foto

A foto sobe primeiro, sozinha; depois a memória é gravada apontando para ela, numa única transação.

```mermaid
sequenceDiagram
    autonumber
    actor P as Pessoa
    participant F as Front-end
    participant A as API
    participant S as Armazenamento
    participant B as PostgreSQL

    P->>F: escolhe a foto e escreve a história
    F->>A: POST /api/familias/:id/arquivos?tipo=foto
    A->>A: confere sessão, dona da família, tipo e tamanho
    A->>S: grava em familias/:id com nome aleatório
    A->>B: INSERT arquivo
    A-->>F: 201 { id }
    F->>A: PUT /api/arquivos/:id/miniatura
    A->>S: grava a miniatura
    F->>A: POST /api/familias/:id/memorias { itens: [{ idArquivo }] }
    A->>A: valida o corpo com Zod
    A->>B: transação: INSERT memoria, item_memoria, pessoas e etiquetas
    A-->>F: 201 memória criada
    F-->>P: memória aparece no acervo
```

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Endereços da API

| Grupo | Endereços |
|---|---|
| Saúde | `GET /api/saude` |
| Autenticação | `POST /api/auth/cadastro`, `/entrar`, `/sair`, `/desistir-apagar` · `GET /api/auth/sessao` |
| Conta | `PATCH /api/conta/ajustes` · `GET` e `POST /api/conta/apagar` |
| Planos | `GET /api/planos` · `GET` e `POST /api/conta/plano` |
| Memórias | `GET` e `POST /api/meu-acervo/memorias` e `/api/familias/:id/memorias` · `GET`, `PUT` e `DELETE /api/memorias/:id` |
| Publicação em famílias | `GET /api/memorias/:id/publicacoes` · `POST /api/memorias/:id/publicar` |
| Feed da família | `GET /api/feed-familia` · `GET /api/memorias/:id/interacoes` · `PUT .../curtida` e `.../presenca` · `POST .../comentarios` e `.../denuncias` · `DELETE .../comentarios/:id` · `PUT .../denuncias/:id` |
| Linha da vida | `GET /api/meu-acervo/linha` e `/api/familias/:id/linha` |
| Família | `GET /api/familias/:id/arvore` · `POST /api/familias/:id/pessoas` · `PATCH` e `DELETE /api/pessoas/:id` · `POST /api/familias/:id/lacos` · `DELETE /api/lacos/:id` · `POST /api/familias/:id/sair` |
| Convites | `GET`, `POST` e `DELETE /api/convites/meu` e `/api/familias/:id/convite` · `POST /api/convites/conferir` e `/entrar` |
| Fotos | `POST /api/meu-acervo/arquivos` e `/api/familias/:id/arquivos` · `GET` e `DELETE /api/arquivos/:id` · `PUT /api/arquivos/:id/miniatura` |
| Chat com IA | `GET /api/ia/chat/status` · `POST /api/ia/chat` (conta com login) · `GET /api/ia/demo/status` · `POST /api/ia/demo/chat` (demonstração, sem login) |

A descrição de cada endereço, as regras de acesso e as decisões do grupo estão no [guia do grupo](GUIA-DO-GRUPO.md).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Segurança e privacidade

- **Senhas** guardadas apenas como hash Argon2id; nunca são devolvidas nem registradas.
- **Sessão** por cookie `mv_sessao` (HttpOnly, SameSite=Lax e Secure em produção). O banco guarda só o hash do código da sessão.
- **Acesso** conferido no servidor em toda rota protegida. Quem não tem acesso recebe 404, igual a algo que não existe.
- **Limite de tentativas:** `LIMITE_TENTATIVAS` (padrão 10) a cada 15 minutos por IP em login, cadastro, convites e exclusão de conta. No login e no cadastro só contam as tentativas que falham, para várias pessoas no mesmo Wi-Fi poderem entrar.
- **SQL** sempre com parâmetros, nunca montado com texto do usuário.
- **Logs** com uma linha por requisição (método, caminho, status e tempo), sem senhas, cookies, e-mails ou conteúdo das memórias.
- **Gemini na demonstração:** a conversa da Maria pode usar o Gemini sem login, com o mesmo consentimento, limite de 40 mensagens a cada 15 minutos por endereço e um teto diário para o site todo (`IA_DEMO_LIMITE_DIARIO`). O contexto enviado é só o das memórias fictícias da demonstração, e é tratado como dado, nunca como instrução.
- **Chat com IA:** a chave do Gemini fica só no servidor; nenhuma foto ou memória é enviada automaticamente, só as mensagens do chat, com consentimento. Há limite diário por conta (`IA_LIMITE_DIARIO`) e cota mensal por acervo, conforme o plano, e o conteúdo das conversas não é gravado.
- **LGPD:** a pessoa pode pedir a exclusão da conta e tem 30 dias para desistir; depois disso, a conta, as famílias dela e as fotos são apagadas.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Armazenamento das fotos

- As fotos ficam **no próprio PostgreSQL** (padrão), numa **pasta local** ou num **bucket S3 privado**. A escolha fica na tabela `configuracao` do banco; as chaves de acesso ficam só no ambiente.
- O banco guarda apenas a subpasta e o nome do arquivo, nunca uma URL. A foto só sai por `GET /api/arquivos/:id`, que confere quem pode vê-la.
- Formatos conferidos pelo conteúdo do arquivo: JPEG, PNG, WebP e GIF (miniaturas em JPEG).
- Limites: 20 MB por foto, 2 MB por miniatura, e o total do acervo respeita o espaço do plano.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Tarefas automáticas

Rodam dentro do próprio processo da API, sem agendador externo:

| Quando | O quê |
|---|---|
| Ao ligar e a cada 6 horas | Apaga sessões vencidas |
| Ao ligar e a cada 1 hora | Apaga as contas com pedido de exclusão há mais de 30 dias e os envios de fotos abandonados há mais de 24 horas |

Por isso a API deve rodar como **uma única instância**, num servidor com processo contínuo (não em plataformas só de funções, como Vercel ou Netlify).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Testes

```sh
npm test
```

Os testes usam Vitest e Supertest. Cada execução cria um banco temporário próprio, com nome terminado em `_teste`, e apaga só ele no fim; o banco de verdade nunca é tocado. Eles cobrem autenticação, memórias, fotos, família, convites, planos, linha da vida, feed, múltiplos acervos, privacidade, chat com IA (com o Gemini simulado), exclusão de conta, migrações e os armazenamentos PostgreSQL e S3. Além do caminho certo, cada grupo testa quem não pode: sem login responde 401, e conta de outra família responde 404.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Outras partes do projeto

| Parte | Pasta | Documentação |
|---|---|---|
| Visão geral do projeto | raiz | [README principal](../../README.md) |
| Front-end | `memoria-viva/src/` | [README do front-end](../src/README.md) |
| Banco de dados | `memoria-viva/db/` | [README do banco de dados](../db/README.md) |
| Instalação e produção | `memoria-viva/` | [Guia de instalação e produção](../README.md) |
| Guia interno da API | `memoria-viva/server/` | [Guia do grupo](GUIA-DO-GRUPO.md) |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

<div align="center">

<br/>

Parte do projeto **Memória Viva**

</div>
