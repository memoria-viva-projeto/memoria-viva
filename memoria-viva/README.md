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
| `API_PORTA` | `3001` | `3001` | Porta da API |
| `DB_HOST` | `localhost` | Endereço do PostgreSQL | |
| `DB_PORTA` | `5432` | `5432` | |
| `DB_USUARIO` | obrigatória | Usuário próprio do site, nunca um superusuário | |
| `DB_SENHA` | vazio | Senha desse usuário | |
| `DB_SSL` | `nao` | `sim` para banco remoto | Conexão com TLS, verificando certificado e endereço |
| `DB_SSL_CA` | vazio | Caminho do certificado do provedor, se ele exigir | Nunca desligue a verificação para contornar erro |
| `DB_NOME` | `memoria_viva` | `memoria_viva` | Só letras, números e `_` |
| `DB_NOME_TESTE` | `memoria_viva_teste` | Não é usada | Nome-base dos bancos temporários do `npm test`; precisa terminar em `_teste` |
| `CORS_ORIGENS` | `http://localhost:5173,http://localhost:4173` | `https://seu-dominio.com.br` | Endereços que podem chamar a API (separados por vírgula) |
| `SESSAO_DIAS` | `14` | `14` | Dias de sessão sem uso (cada uso renova) |
| `ARQUIVOS_PASTA` | `armazenamento/` do projeto | Caminho absoluto fora do projeto | Pasta das fotos, no armazenamento local |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | vazio | Chaves do bucket (ou papel IAM do servidor) | Acesso ao bucket, no armazenamento S3 |
| `GEMINI_API_KEY` | vazio | Chave do Google AI Studio | Chat com IA; sem chave, o chat fica desligado. Nunca vai para o navegador nem para o git |
| `GEMINI_MODELO` | `gemini-3.5-flash-lite` | Um dos modelos de texto aceitos | Modelo usado no chat |
| `IA_LIMITE_DIARIO` | `2` | De 1 a 30 | Mensagens por conta e por dia (UTC) |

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

### O que é preciso

- Servidor com Node.js 22.9+, um PostgreSQL 16+ (na mesma máquina ou gerenciado, com `DB_SSL=sim`) e um proxy reverso com HTTPS (por exemplo, nginx).
- Por padrão, as fotos ficam no próprio PostgreSQL. Para volumes grandes, use um **bucket S3** privado (AWS, Cloudflare R2, Backblaze B2 ou MinIO).
- A porta do banco (5432) nunca fica aberta para a internet: só o servidor da API acessa.
- **Uma única instância da API.** O limite de tentativas de login e as tarefas automáticas ficam na memória do processo.
- **HTTPS obrigatório:** com `NODE_ENV=production`, o cookie de sessão só trafega por HTTPS.
- A API não roda em plataformas só de funções (Vercel, Netlify), porque é um processo contínuo com tarefas periódicas.

### Passo a passo

```sh
git clone https://github.com/memoria-viva-projeto/memoria-viva.git /srv/memoria-viva
cd /srv/memoria-viva/memoria-viva
npm ci
# definir as variáveis de ambiente (por exemplo, no arquivo do serviço systemd)
npm run db:verificar
npm run db:migrar
npm run build
# ligar a API: NODE_ENV=production node server/index.js
```

A cada nova versão: `git pull`, `npm ci`, `npm run db:migrar`, `npm run build` e reiniciar a API.

O usuário do PostgreSQL e suas permissões estão no [README do banco de dados](db/README.md#como-criar-e-atualizar-o-banco).

### Serviço da API (systemd)

```ini
[Unit]
Description=Memoria Viva API
After=network.target
# com o banco na mesma máquina, acrescente aqui o serviço do PostgreSQL

[Service]
WorkingDirectory=/srv/memoria-viva/memoria-viva
EnvironmentFile=/etc/memoria-viva.env
ExecStart=/usr/bin/node server/index.js
Restart=always
User=memoriaviva

[Install]
WantedBy=multi-user.target
```

O usuário do processo precisa ler, gravar e apagar em `ARQUIVOS_PASTA`. Ao receber SIGTERM, a API fecha a porta e as conexões com o banco antes de sair. Os logs vão para a saída padrão (`journalctl -u memoria-viva-api`).

### Proxy reverso (nginx)

```nginx
server {
    listen 443 ssl http2;
    server_name seu-dominio.com.br;
    # ssl_certificate / ssl_certificate_key (por exemplo, Let's Encrypt)

    root /srv/memoria-viva/memoria-viva/dist;

    # envios de até 20 MB por foto, sem guardar o arquivo inteiro no nginx
    client_max_body_size 25m;

    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_request_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location / {
        try_files $uri /index.html;
    }
}

server {
    listen 80;
    server_name seu-dominio.com.br;
    return 301 https://$host$request_uri;
}
```

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Backup

O banco e as fotos andam juntos: pause os envios e copie os dois no mesmo horário. Com as fotos no PostgreSQL (padrão), o backup do banco já leva as fotos.

```sh
pg_dump -h 127.0.0.1 -U memoria_viva -Fc -f memoria_viva-$(date +%F).dump memoria_viva
# S3: ative o versionamento do bucket (ou copie com: aws s3 sync s3://<bucket> <destino>)
# pasta local: tar czf arquivos-$(date +%F).tgz -C /var/lib/memoria-viva arquivos
```

Ao restaurar, restaure os dois antes de ligar a API: a limpeza automática apaga, a cada hora, fotos do armazenamento que não têm registro no banco. O conteúdo é dado pessoal de famílias (LGPD): os backups devem ser criptografados e ter acesso restrito.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Checklist de publicação

- [ ] `npm run db:verificar` mostra as migrações `000` a `015` aplicadas e nenhuma foto sem cópia.
- [ ] `https://seu-dominio.com.br/api/saude` responde `{"ok":true,"banco":"conectado"}`.
- [ ] Abrir `https://seu-dominio.com.br/conta` direto na barra de endereço carrega o site (sem erro 404).
- [ ] Criar conta, sair e entrar de novo; o cookie `mv_sessao` aparece como Secure e HttpOnly.
- [ ] Guardar uma memória com foto e abri-la em outro aparelho; a foto aparece.
- [ ] O endereço de uma foto aberto numa janela anônima responde 401 ou 404, nunca a imagem.
- [ ] Errar a senha em dois aparelhos diferentes: um não bloqueia o outro.
- [ ] Reiniciar o servidor: a API volta sozinha e as fotos continuam disponíveis.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Pendências conhecidas

| Pendência | Efeito | Onde |
|---|---|---|
| Falta `app.set("trust proxy", 1)` | **Obrigatório antes de produção.** Atrás do nginx, a API vê todos com o mesmo IP, e o limite de tentativas de login passa a valer para o site inteiro | `server/app.js` |
| Não há script `start` nem `engines` | Em produção, a API é ligada com `node server/index.js` | `package.json` |
| `vercel.json` desatualizado | Descreve uma publicação só do front-end, que não atende mais o projeto | `vercel.json` |
| Chat com IA em modo de teste | O Gemini é chamado com chave gratuita e só deve receber dados fictícios; antes de uso real, é preciso revisar a política de dados e a cota | `server/integracoes/gemini.js` |
| Ainda não há pagamento | Escolher e trocar de plano é uma simulação: o plano muda no banco e os limites valem, mas nada é cobrado | `server/servicos/planos.js` |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

<div align="center">

<br/>

Parte do projeto **Memória Viva**

</div>
