<div align="center" id="readme-top">

<img src="../public/marca/logo.svg" height="90" alt="Memória Viva"/>

### Banco de dados

Esquema, migrações e documentação do banco do Memória Viva.

<br/>

[![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16+-B85D3B?style=for-the-badge&logo=postgresql&logoColor=F5DF8D&labelColor=1E375A)](https://www.postgresql.org)
[![Migrações](https://img.shields.io/badge/Migra%C3%A7%C3%B5es-000_a_015-F5DF8D?style=for-the-badge&labelColor=1E375A)](migracoes)

</div>

---

## Índice

- [Visão geral](#visão-geral)
- [Onde fica](#onde-fica)
- [Como criar e atualizar o banco](#como-criar-e-atualizar-o-banco)
- [Migrações](#migrações)
- [Tabelas](#tabelas)
- [Convenções e segurança](#convenções-e-segurança)
- [Configuração do armazenamento](#configuração-do-armazenamento)
- [Como mudar o banco](#como-mudar-o-banco)
- [Vindo de uma instalação MySQL](#vindo-de-uma-instalação-mysql)
- [Outras partes do projeto](#outras-partes-do-projeto)

---

## Visão geral

O banco é um **PostgreSQL 16 ou mais novo** (validado na versão 16.16), local ou gerenciado, como o Supabase. Ele é criado e atualizado **pelas migrações**: arquivos SQL numerados que rodam uma vez cada, em ordem e cada um numa transação. Assim, qualquer pessoa do grupo, o servidor de testes e o de produção chegam exatamente ao mesmo esquema.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Onde fica

| Caminho | Conteúdo |
|---|---|
| [`migracoes/`](migracoes) | As migrações, de `000_base.sql` a `015_multiplos_acervos.sql`. São elas que criam o banco |
| [`schema.sql`](schema.sql) | Esquema consolidado, gerado de um PostgreSQL migrado. Serve de consulta ou para importar num banco vazio |
| [`banco-memoria-viva.csv`](banco-memoria-viva.csv) | Dicionário de dados: cada coluna de cada tabela, com tipo, chaves, nulidade, restrições e descrição |
| [`../server/migracoes.js`](../server/migracoes.js) | Código que aplica as migrações e confere o que já rodou |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Como criar e atualizar o banco

**Pré-requisitos:** PostgreSQL 16+ instalado e em execução, e Node.js 22.9 ou mais novo. Os comandos rodam na pasta `memoria-viva/`, com o `.env.local` preenchido (`DB_USUARIO` e `DB_SENHA`).

```sh
npm run db:local       # confere se o PostgreSQL local está acessível
npm run db:migrar      # cria o banco (se houver permissão) e aplica as migrações pendentes
npm run db:verificar   # mostra o estado do banco, sem alterar nada
```

| Comando | O que faz |
|---|---|
| `npm run db:local` | Confere a conexão com o PostgreSQL local já instalado. Não cria servidor |
| `npm run db:migrar` | Cria o banco, se o usuário tiver permissão, e aplica só as migrações pendentes, uma transação por arquivo |
| `npm run db:verificar` | Mostra as migrações aplicadas, o que falta e quantas fotos ainda não têm cópia no banco |
| `npm run db:sincronizar-fotos` | Copia para o banco as fotos antigas guardadas em pasta local (ver [armazenamento](#configuração-do-armazenamento)) |
| `npm run db:marcar-base` | Só para um banco PostgreSQL criado à mão com o esquema base: registra a `000_base` como aplicada |

Se o usuário não puder criar bancos, um administrador cria o banco vazio e passa a propriedade a ele:

```sql
CREATE ROLE memoria_viva LOGIN PASSWORD '<senha forte>';
CREATE DATABASE memoria_viva WITH OWNER memoria_viva ENCODING 'UTF8' TEMPLATE template0;
```

**Alternativa:** importar o [`schema.sql`](schema.sql) uma única vez num banco vazio (pelo pgAdmin ou com `psql -v ON_ERROR_STOP=1 -f schema.sql`). Ele já registra as migrações, e o `db:migrar` passa a aplicar só as próximas. Não misture as duas formas nem rode o `schema.sql` sobre um banco existente.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Migrações

Cada migração aplicada fica registrada na tabela `migracao_aplicada`, junto com o SHA-256 do arquivo. Se alguém editar uma migração que já rodou, o `db:migrar` avisa.

| Migração | O que faz |
|---|---|
| `000_base.sql` | Esquema base e catálogo de planos |
| `001_sessao.sql` | Tabela `sessao` (login; guarda só o hash do código do cookie) |
| `002_convite_familia.sql` | Código de convite fixo da família |
| `003_apagar_conta.sql` | `usuario.apagar_em`: pedido de exclusão com 30 dias para desistir |
| `004_arquivos.sql` | Fotos no servidor, ligadas às memórias; etiquetas por foto; `memoria.versao` |
| `005_reducao_escopo.sql` | Redução de escopo para fotos e álbuns: remove receita, música, vídeo e conselho; datas passam para colunas da própria tabela; cria a tabela `configuracao` |
| `006_sem_audio.sql` | Remove os áudios; `arquivo` e `item_memoria` passam a guardar só fotos |
| `007_planos_novos.sql` | Planos Grátis, Individual, Família e Família Ampliada (as contas são mantidas) |
| `008_planos_na_conta.sql` | Textos da tela de planos e, na conta, o ciclo (mensal ou anual) e a data de início do plano |
| `009_indices_postgresql.sql` | Índices de apoio às chaves estrangeiras, que o MySQL criava sozinho |
| `010_chat_gemini.sql` | Contador diário de mensagens do chat com IA (sem guardar o conteúdo) |
| `011_visibilidade_memoria.sql` | Separa memórias privadas das publicadas no feed; preserva o acesso das existentes |
| `012_proteger_tabelas_supabase.sql` | Ativa RLS em todas as tabelas, sem políticas públicas |
| `013_interacoes_feed.sql` | Presença declarada e denúncias no feed, reaproveitando comentários e reações |
| `014_fotos_compartilhadas.sql` | Tabela privada com o conteúdo das fotos; o armazenamento local passa a ser no banco |
| `015_multiplos_acervos.sql` | Publicação de uma memória em várias famílias e cota mensal de IA por acervo |

As migrações 005 e 006 apagam conteúdos fora do escopo, e a 007 substitui os planos antigos. Antes de migrar dados reais, faça backup com `pg_dump`.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Tabelas

O diagrama mostra as tabelas e as chaves estrangeiras reais do esquema. Cada família tem o próprio acervo: pessoas, memórias e fotos pertencem a uma família, e uma conta (`usuario`) tem o seu acervo pessoal e pode participar de outras famílias por meio da sua `pessoa`.

```mermaid
erDiagram
    plano ||--o{ usuario : "assina"
    usuario ||--o{ sessao : "abre"
    usuario ||--o{ familia : "cria"
    usuario |o--o{ pessoa : "é"
    usuario ||--o{ arquivo : "envia"
    usuario ||--o{ uso_ia_texto : "usa a IA"

    familia ||--o{ pessoa : "tem"
    familia ||--o{ memoria : "guarda"
    familia ||--o{ arquivo : "armazena"
    familia ||--o{ laco : "registra"
    familia ||--o{ convite : "emite"
    familia ||--o{ publicacao_familia : "recebe"
    familia ||--o{ uso_ia_acervo_mes : "consome IA"

    pessoa ||--o{ laco : "de / para"
    pessoa ||--o{ pessoa_gosto : "tem"
    pessoa ||--o{ convite : "convida"
    pessoa |o--o{ memoria : "envia"
    arquivo |o--o{ pessoa : "foto de perfil"

    memoria ||--o{ item_memoria : "contém"
    arquivo ||--o{ item_memoria : "é usado em"
    arquivo |o--o{ memoria : "capa"
    memoria ||--o{ memoria_pessoa : "mostra"
    pessoa |o--o{ memoria_pessoa : "aparece em"
    memoria ||--o{ memoria_etiqueta : "etiquetada"
    item_memoria ||--o{ item_etiqueta : "etiquetado"
    item_memoria ||--o{ marcacao : "marca rostos"
    pessoa ||--o{ marcacao : "é marcada"
    memoria ||--o{ publicacao_familia : "é publicada"

    memoria ||--o{ comentario : "recebe"
    memoria ||--o{ reacao : "recebe"
    memoria ||--o{ presenca_memoria : "registra presença"
    memoria ||--o{ denuncia_memoria : "recebe denúncia"
    memoria ||--o{ compartilhamento : "é compartilhada"
    memoria ||--o{ sugestao_ia : "recebe"
    pessoa ||--o{ comentario : "escreve"
    pessoa ||--o{ reacao : "reage"
    pessoa ||--o{ presenca_memoria : "estava lá"
    pessoa ||--o{ denuncia_memoria : "denuncia"
```

Três tabelas não aparecem no diagrama porque não têm chave estrangeira: `configuracao` (parâmetros do sistema), `migracao_aplicada` (controle das migrações) e `arquivo_conteudo` (o conteúdo das fotos, ligado ao registro em `arquivo` pela subpasta e pelo nome).

| Grupo | Tabelas |
|---|---|
| Contas e planos | `plano`, `usuario`, `sessao` |
| Família | `familia`, `pessoa`, `laco`, `convite`, `pessoa_gosto` |
| Memórias | `memoria`, `item_memoria`, `arquivo`, `arquivo_conteudo`, `memoria_pessoa`, `memoria_etiqueta`, `item_etiqueta`, `marcacao` |
| Feed e famílias | `publicacao_familia`, `comentario`, `reacao`, `presenca_memoria`, `denuncia_memoria`, `compartilhamento` |
| Inteligência artificial | `sugestao_ia`, `uso_ia_texto`, `uso_ia_acervo_mes` |
| Sistema | `configuracao`, `migracao_aplicada` |

A descrição de cada coluna está no [dicionário de dados](banco-memoria-viva.csv).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Convenções e segurança

- **Datas em UTC.** O fuso do servidor não interfere.
- **Datas do jeito que a pessoa lembra.** Dia exato, só o mês, só o ano, "por volta de", década, período ou "não sei" ficam em colunas da própria tabela: `memoria.data_*` e `item_memoria.data_*` (`modo`, `dia`, `mes`, `ano`, `ano_fim`, `aprox`), e `pessoa.nasc_*` e `pessoa.fal_*`.
- **Consultas parametrizadas.** O código escreve `?` e o adaptador converte para `$1`, `$2`; nenhum texto do usuário entra montado no SQL.
- **RLS ativado** em todas as tabelas (migração 012), sem políticas públicas: nada é acessível diretamente pela Data API do Supabase, só pela API do projeto.
- **Senhas e sessões só como hash.** Nenhuma senha ou código de sessão é guardado em texto, e a IA não tem o conteúdo das conversas gravado.
- **Chaves estrangeiras com índices** nas ligações entre tabelas (migração 009).
- **Conexão remota com TLS verificado** (`DB_SSL=sim` e, se o provedor exigir, `DB_SSL_CA` com o certificado dele). Nunca desligue a verificação do certificado.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Configuração do armazenamento

A tabela `configuracao` (chave e valor) permite mudar o comportamento sem alterar o código. Ela nunca guarda senhas ou chaves de acesso.

| Chave | Valor | Para quê |
|---|---|---|
| `armazenamento` | `postgres` (padrão), `local` ou `s3` | Onde ficam as fotos |
| `s3_bucket` | ex.: `memoria-viva-fotos` | Nome do bucket |
| `s3_regiao` | ex.: `sa-east-1` | Região do bucket |
| `s3_endereco` | vazio = AWS | Para Cloudflare R2, Backblaze B2 ou MinIO |

- **`postgres`:** o conteúdo das fotos fica na tabela `arquivo_conteudo`, e qualquer servidor ligado ao mesmo banco enxerga as mesmas fotos. Para volumes grandes, prefira um bucket.
- **Fotos antigas em pasta local:** depois da migração 014, rode `npm run db:sincronizar-fotos` no computador onde elas foram enviadas. A cópia só acrescenta o que falta e não apaga nada.

A API lê esta tabela ao ligar.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Como mudar o banco

1. Crie o próximo arquivo numerado em `migracoes/` (por exemplo, `016_...sql`).
2. Nunca edite uma migração que já foi aplicada.
3. Não use `DROP` nem `TRUNCATE` sem combinar com o grupo.
4. Rode `npm run db:migrar` e `npm test`.
5. Atualize o [`schema.sql`](schema.sql) e o [dicionário de dados](banco-memoria-viva.csv).

O backup do banco, junto com o das fotos, está no [guia de instalação e produção](../README.md#backup).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Vindo de uma instalação MySQL

Até a migração 008, o projeto usava MySQL 8. A versão PostgreSQL não lê um banco MySQL, e um dump de MySQL não é restaurável diretamente no PostgreSQL. Para levar dados reais:

1. Pare as gravações e faça backup do MySQL e das fotos.
2. Prepare um PostgreSQL vazio e aplique as migrações.
3. Transfira os dados com um processo controlado, conferindo IDs, chaves, datas em UTC, JSON e codificação. Não copie a tabela `migracao_aplicada`: os checksums das migrações PostgreSQL são outros.
4. Reajuste as sequências de identidade, confira quantidades e integridade, e valide cadastro, login, permissões e fotos com dados fictícios antes da troca definitiva.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Outras partes do projeto

| Parte | Pasta | Documentação |
|---|---|---|
| Visão geral do projeto | raiz | [README principal](../../README.md) |
| Front-end | `memoria-viva/src/` | [README do front-end](../src/README.md) |
| Back-end (API) | `memoria-viva/server/` | [README do back-end](../server/README.md) |
| Instalação e produção | `memoria-viva/` | [Guia de instalação e produção](../README.md) |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

<div align="center">

<br/>

Parte do projeto **Memória Viva**

</div>
