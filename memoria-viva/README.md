<div align="center" id="readme-top">

<img src="public/marca/logo.svg" height="90" alt="Memória Viva"/>

### Guia de instalação e produção

Como configurar, rodar e publicar o Memória Viva.

<br/>

[![Node.js](https://img.shields.io/badge/Node.js_22.9+-B85D3B?style=for-the-badge&logo=nodedotjs&logoColor=F5DF8D&labelColor=1E375A)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16+-B85D3B?style=for-the-badge&logo=postgresql&logoColor=F5DF8D&labelColor=1E375A)](https://www.postgresql.org)

</div>

---

## Índice

- [Antes de começar](#antes-de-começar)
- [Requisitos](#requisitos)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Instalação para desenvolvimento](#instalação-para-desenvolvimento)
- [Produção](#produção)
- [Backup](#backup)
- [Checklist de publicação](#checklist-de-publicação)
- [Pendências conhecidas](#pendências-conhecidas)

---

## Antes de começar

Esta pasta reúne as três partes do projeto, que compartilham o mesmo `package.json`. Este guia cobre o que vale para o conjunto: configuração, instalação e publicação. O funcionamento de cada parte está na documentação dela:

| Parte | Documentação |
|---|---|
| Visão geral e arquitetura | [README principal](../README.md) |
| Front-end | [`src/README.md`](src/README.md) |
| Back-end | [`server/README.md`](server/README.md) |
| Banco de dados | [`db/README.md`](db/README.md) |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Requisitos

| Item | Versão | Observação |
|---|---|---|
| Node.js | 22.9 ou mais novo | Os scripts usam `--env-file-if-exists` |
| PostgreSQL | 16 ou mais novo | Local ou gerenciado (por exemplo, Supabase); validado na 16.16 |
| npm | O que acompanha o Node.js | |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Variáveis de ambiente

A API lê as variáveis ao ligar e não sobe se faltar alguma obrigatória, indicando qual. Em desenvolvimento, os scripts leem o arquivo `.env.local`, criado a partir do [`.env.example`](.env.example). **O `.env.local` nunca vai para o git.**

O front-end não usa variáveis de ambiente: nenhuma chave ou senha chega ao navegador.

| Variável | Padrão | Em produção | Para quê |
|---|---|---|---|
| `NODE_ENV` | `development` | `production` | Cookie de sessão só por HTTPS; bloqueia o `db:plano` |
| `API_PORTA` | `3001` | `10000` (Render) | Porta da API |
| `TRUST_PROXY` | `0` | `2` (Vercel + Render) | Quantos proxies ficam na frente da API, para o limite de tentativas usar o IP real de cada pessoa |
| `DB_HOST` | `localhost` | Endereço do PostgreSQL | |
| `DB_PORTA` | `5432` | `5432` | |
| `DB_USUARIO` | obrigatória | Usuário próprio do site, nunca um superusuário | |
| `DB_SENHA` | vazio | Senha desse usuário | |
| `DB_SSL` | `nao` | `sim` para banco remoto | Conexão com TLS, verificando certificado e endereço |
| `DB_SSL_CA` | vazio | Caminho do certificado do provedor, se ele exigir | Nunca desligue a verificação para contornar erro |
| `DB_NOME` | `memoria_viva` | `memoria_viva` | Só letras, números e `_` |
| `DB_NOME_TESTE` | `memoria_viva_teste` | Não é usada | Nome-base dos bancos temporários do `npm test`; precisa terminar em `_teste` |
| `CORS_ORIGENS` | `http://localhost:5173,http://localhost:4173` | Endereço do site na Vercel | Endereços que podem chamar a API (separados por vírgula) |
| `SESSAO_DIAS` | `14` | `14` | Dias de sessão sem uso (cada uso renova) |
| `ARQUIVOS_PASTA` | `armazenamento/` do projeto | Caminho absoluto fora do projeto | Pasta das fotos, no armazenamento local |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | vazio | Chaves do bucket (ou papel IAM do servidor) | Acesso ao bucket, no armazenamento S3 |
| `GEMINI_API_KEY` | vazio | Chave do Google AI Studio | Chat com IA; sem chave, o chat fica desligado. Nunca vai para o navegador nem para o git |
| `GEMINI_MODELO` | `gemini-3.5-flash-lite` | Um dos modelos de texto aceitos | Modelo usado no chat |
| `IA_LIMITE_DIARIO` | `2` | De 1 a 30 | Mensagens de IA por conta e por dia (UTC) |
| `IA_DEMO` | `sim` | `sim` | Gemini também na conversa da demonstração da Maria, sem login |
| `IA_DEMO_LIMITE_DIARIO` | `300` | De 1 a 5000 | Teto de mensagens de IA por dia na demonstração, somando todos os visitantes |
| `LIMITE_TENTATIVAS` | `10` | `30` em eventos | Tentativas por endereço a cada 15 minutos em login, cadastro e convites; no login, só as que falham contam |

Onde as fotos ficam (PostgreSQL, pasta local ou S3, bucket e região) não é variável de ambiente: é definido na tabela `configuracao` do banco, descrita no [README do banco de dados](db/README.md#configuração-do-armazenamento).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Instalação para desenvolvimento

Os comandos estão no [início rápido do README principal](../README.md#como-rodar). Pontos importantes:

- O `.env.local` é criado a partir do `.env.example`; para desenvolver, basta preencher `DB_USUARIO` e `DB_SENHA`.
- `npm run db:verificar` mostra o estado do banco sem alterar nada. É útil antes do primeiro `db:migrar`.
- O site em `localhost:5173` repassa as chamadas a `/api` para a API, então os dois terminais (`npm run api` e `npm run dev`) precisam estar abertos.

**PostgreSQL local:** instale e inicie o PostgreSQL antes (no Windows, pelo instalador oficial; ele cria o serviço e pede a senha do usuário `postgres`). Use essa senha no `.env.local`. O `npm run db:local` confere se a conexão funciona. Se o usuário não puder criar bancos, crie o banco vazio pelo pgAdmin, conforme o [README do banco de dados](db/README.md#como-criar-e-atualizar-o-banco).

**Chat com IA:** para testar, gere uma chave gratuita no [Google AI Studio](https://aistudio.google.com/api-keys) e coloque em `GEMINI_API_KEY`. O chat está em modo de teste: use só dados fictícios.

Os comandos de cada parte estão na documentação dela: [front-end](src/README.md#como-rodar), [back-end](server/README.md#como-rodar) e [banco de dados](db/README.md#como-criar-e-atualizar-o-banco).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Produção

O Memória Viva fica no ar em três serviços, cada um com uma parte:

| Parte | Serviço | Configuração no projeto |
|---|---|---|
| Site (front-end) | **Vercel** | [`vercel.json`](vercel.json): serve o site e repassa `/api/*` para o Render |
| API (back-end) | **Render** | [`render.yaml`](../render.yaml), na raiz do repositório |
| Banco de dados e fotos | **Supabase** (PostgreSQL) | As migrações de [`db/migracoes/`](db/migracoes) |

```mermaid
flowchart LR
    N["Navegador"] -- "HTTPS" --> V["Vercel<br/>site"]
    V -- "/api/* repassado" --> R["Render<br/>API Node.js"]
    R -- "TLS verificado" --> S[("Supabase<br/>PostgreSQL e fotos")]
    R -- "HTTPS" --> G(["Google Gemini"])
```

Como a Vercel repassa as chamadas `/api` para o Render, o navegador enxerga site e API no mesmo endereço. Por isso o cookie de login funciona sem nenhuma configuração extra.

### 1. Banco (Supabase)

1. Com as credenciais do Supabase no `.env.local`, rode `npm run db:migrar` e depois `npm run db:verificar`, que deve mostrar as migrações `000` a `015` aplicadas.
2. No painel do Supabase, em **Connect**, copie os dados do **Session pooler** (host, porta 5432, usuário no formato `postgres.<id do projeto>` e banco). Use o pooler: o endereço direto do banco é só IPv6, e o Render não o alcança.

### 2. API (Render)

1. No Render, **New → Blueprint** e escolha este repositório. O Render lê o `render.yaml` e cria o serviço `memoria-viva-api`.
2. Preencha as variáveis pedidas (os limites de IA e de tentativas já vêm ajustados para uso em evento): `DB_HOST`, `DB_USUARIO`, `DB_SENHA` e `DB_NOME` do Session pooler, `CORS_ORIGENS` com o endereço do site na Vercel e, se for usar o chat, `GEMINI_API_KEY`.
3. Ao terminar o deploy, abra `https://<serviço>.onrender.com/api/saude`. A resposta deve ser `{"ok":true,"banco":"conectado"}`. Se a API não ligar, o log do Render mostra o motivo (em geral, um dado do banco errado).
4. Se o Render der ao serviço um endereço diferente de `memoria-viva-api.onrender.com`, atualize o destino em [`vercel.json`](vercel.json).

O plano gratuito do Render desliga a API depois de 15 minutos sem uso. O primeiro acesso depois disso demora a responder, e as tarefas automáticas só rodam enquanto ela está ligada.

### 3. Site (Vercel)

1. No projeto da Vercel, em **Settings → General**, defina **Root Directory** como `memoria-viva`. O build padrão do Vite (`npm run build`, pasta `dist`) já serve.
2. Publique de novo. A partir daí, cada envio para a `main` atualiza o site e a API sozinhos.

## Backup

O banco e as fotos andam juntos: pause os envios e copie os dois no mesmo horário. Com as fotos no PostgreSQL (padrão), o backup do banco já leva as fotos.

```sh
pg_dump -h <host do Session pooler> -p 5432 -U <usuário> -Fc -f memoria_viva-$(date +%F).dump <banco>
```

Ao restaurar, restaure os dois antes de ligar a API: a limpeza automática apaga, a cada hora, fotos do armazenamento que não têm registro no banco. O conteúdo é dado pessoal de famílias (LGPD): os backups devem ser criptografados e ter acesso restrito.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Checklist de publicação

- [ ] `npm run db:verificar` mostra as migrações `000` a `015` aplicadas e nenhuma foto sem cópia.
- [ ] `https://<site>.vercel.app/api/saude` responde `{"ok":true,"banco":"conectado"}`, passando pela Vercel até o Render.
- [ ] Abrir `https://<site>.vercel.app/conta` direto na barra de endereço carrega o site (sem erro 404).
- [ ] Criar conta, sair e entrar de novo; o cookie `mv_sessao` aparece como Secure e HttpOnly.
- [ ] Guardar uma memória com foto e abri-la em outro aparelho; a foto aparece.
- [ ] O endereço de uma foto aberto numa janela anônima responde 401 ou 404, nunca a imagem.
- [ ] Errar a senha em dois aparelhos diferentes: um não bloqueia o outro.
- [ ] Enviar uma foto grande (perto de 20 MB) pelo site publicado: o envio passa pelo repasse da Vercel.
- [ ] Reiniciar o serviço no Render: a API volta sozinha e as fotos continuam disponíveis.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Pendências conhecidas

| Pendência | Efeito | Onde |
|---|---|---|
| Render gratuito desliga sem uso | Depois de 15 minutos parada, a API demora a responder no primeiro acesso | Plano do Render |
| Envio de fotos grandes pela Vercel | A documentação da Vercel não informa o limite de tamanho do repasse; confirmar com uma foto perto de 20 MB depois de publicar | `vercel.json` |
| Chat com IA em modo de teste | O Gemini é chamado com chave gratuita e só deve receber dados fictícios; antes de uso real, é preciso revisar a política de dados e a cota | `server/integracoes/gemini.js` |
| Ainda não há pagamento | Escolher e trocar de plano é uma simulação: o plano muda no banco e os limites valem, mas nada é cobrado | `server/servicos/planos.js` |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

<div align="center">

<br/>

Parte do projeto **Memória Viva**

</div>
