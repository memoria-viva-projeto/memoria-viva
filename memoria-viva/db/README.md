<div align="center" id="readme-top">

<img src="../public/marca/logo.svg" height="90" alt="Memória Viva"/>

### Banco de dados

Esquema, migrações e documentação do banco do Memória Viva.

<br/>

[![MySQL](https://img.shields.io/badge/MySQL_8-B85D3B?style=for-the-badge&logo=mysql&logoColor=F5DF8D&labelColor=1E375A)](https://www.mysql.com)
[![Migrações](https://img.shields.io/badge/Migra%C3%A7%C3%B5es-000_a_008-F5DF8D?style=for-the-badge&labelColor=1E375A)](migracoes)

</div>

---

## Índice

- [Visão geral](#visão-geral)
- [Onde fica](#onde-fica)
- [Como criar e atualizar o banco](#como-criar-e-atualizar-o-banco)
- [Migrações](#migrações)
- [Tabelas](#tabelas)
- [Convenções](#convenções)
- [Configuração do armazenamento](#configuração-do-armazenamento)
- [Como mudar o banco](#como-mudar-o-banco)
- [Backup](#backup)
- [Outras partes do projeto](#outras-partes-do-projeto)

---

## Visão geral

O banco é um **MySQL 8** com charset `utf8mb4` e collation `utf8mb4_0900_ai_ci`. Ele é criado e atualizado **somente pelas migrações**: arquivos SQL numerados que rodam uma vez cada, em ordem. Assim, qualquer pessoa do grupo, o servidor de testes e o de produção chegam exatamente ao mesmo esquema.

MariaDB (por exemplo, o do XAMPP) não é compatível, porque não tem a collation `utf8mb4_0900_ai_ci`.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Onde fica

| Caminho | Conteúdo |
|---|---|
| [`migracoes/`](migracoes) | As migrações, de `000_base.sql` a `008_planos_na_conta.sql`. São elas que criam o banco |
| [`schema.sql`](schema.sql) | Retrato do esquema atual, para consulta. **Não deve ser executado** |
| [`banco-memoria-viva.csv`](banco-memoria-viva.csv) | Dicionário de dados: cada coluna de cada tabela, com tipo, chaves, nulidade e descrição |
| [`../server/migracoes.js`](../server/migracoes.js) | Código que aplica as migrações e confere o que já rodou |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Como criar e atualizar o banco

**Pré-requisitos:** MySQL 8 e Node.js 22.9 ou mais novo. Os comandos rodam na pasta `memoria-viva/`, com o `.env.local` preenchido (`DB_USUARIO` e `DB_SENHA`).

```sh
npm run db:verificar   # mostra o estado do banco, sem alterar nada
npm run db:migrar      # cria o banco se faltar e aplica as migrações pendentes
```

| Comando | O que faz |
|---|---|
| `npm run db:verificar` | Mostra quais migrações já foram aplicadas e o que falta |
| `npm run db:migrar` | Cria o banco, se não existir, e aplica só as migrações que ainda não rodaram |
| `npm run db:local` | Liga um MySQL só do projeto, sem senha, na `DB_PORTA` do `.env.local` (padrão 3307; Windows) |
| `npm run db:marcar-base` | Para um banco criado à mão com o esquema base: registra a `000_base` como aplicada |

O usuário do banco precisa das permissões CREATE, ALTER, INDEX, REFERENCES, SELECT, INSERT, UPDATE e DELETE. Exemplo para produção:

```sql
CREATE DATABASE memoria_viva CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'memoria_viva'@'localhost' IDENTIFIED BY '<senha forte>';
GRANT ALL PRIVILEGES ON memoria_viva.* TO 'memoria_viva'@'localhost';
```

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
| `007_planos_novos.sql` | Planos Grátis, Individual, Família e Família Ampliada |
| `008_planos_na_conta.sql` | Textos da tela de planos e, na conta, o ciclo (mensal ou anual) e a data de início do plano |

As migrações 005 e 006 são as únicas que apagam dados. Antes de aplicá-las num banco com dados reais, faça um `mysqldump`.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Tabelas

O diagrama mostra as tabelas e as chaves estrangeiras reais do esquema. Cada família tem o próprio acervo: pessoas, memórias e fotos pertencem a uma família, e uma conta (`usuario`) pode ser dona de uma família e membro de outras por meio da sua `pessoa`.

```mermaid
erDiagram
    plano ||--o{ usuario : "assina"
    usuario ||--o{ sessao : "abre"
    usuario ||--o{ familia : "cria"
    usuario |o--o{ pessoa : "é"
    usuario ||--o{ arquivo : "envia"

    familia ||--o{ pessoa : "tem"
    familia ||--o{ memoria : "guarda"
    familia ||--o{ arquivo : "armazena"
    familia ||--o{ laco : "registra"
    familia ||--o{ convite : "emite"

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

    memoria ||--o{ comentario : "recebe"
    memoria ||--o{ reacao : "recebe"
    memoria ||--o{ compartilhamento : "é compartilhada"
    memoria ||--o{ sugestao_ia : "recebe"
    pessoa ||--o{ comentario : "escreve"
    pessoa ||--o{ reacao : "reage"
```

As tabelas `configuracao` e `migracao_aplicada` não aparecem no diagrama porque não se ligam às outras: a primeira guarda parâmetros do sistema e a segunda, o controle das migrações.

| Grupo | Tabelas |
|---|---|
| Contas e planos | `plano`, `usuario`, `sessao` |
| Família | `familia`, `pessoa`, `laco`, `convite`, `pessoa_gosto` |
| Memórias | `memoria`, `item_memoria`, `arquivo`, `memoria_pessoa`, `memoria_etiqueta`, `item_etiqueta`, `marcacao` |
| Interação | `comentario`, `reacao`, `compartilhamento`, `sugestao_ia` |
| Sistema | `configuracao`, `migracao_aplicada` |

A descrição de cada coluna está no [dicionário de dados](banco-memoria-viva.csv).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Convenções

- **Datas em UTC.** Cada conexão da API faz `SET time_zone = '+00:00'`; o fuso do servidor não interfere.
- **Datas do jeito que a pessoa lembra.** Dia exato, só o mês, só o ano, "por volta de", década, período ou "não sei" ficam em colunas da própria tabela: `memoria.data_*` e `item_memoria.data_*` (`modo`, `dia`, `mes`, `ano`, `ano_fim`, `aprox`), e `pessoa.nasc_*` e `pessoa.fal_*`. Na década, o ano guardado é o primeiro (1970).
- **Fotos sem URL.** A tabela `arquivo` guarda só a subpasta e o nome do arquivo; o conteúdo sai apenas pela API, que confere quem pode ver.
- **Senhas e sessões só como hash.** Nenhuma senha ou código de sessão é guardado em texto.
- **Chaves estrangeiras** nas ligações entre tabelas, para o banco não aceitar referências quebradas.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Configuração do armazenamento

A tabela `configuracao` (chave e valor) permite mudar o comportamento sem alterar o código. Ela nunca guarda senhas ou chaves de acesso.

| Chave | Valor | Para quê |
|---|---|---|
| `armazenamento` | `local` (padrão) ou `s3` | Onde ficam as fotos |
| `s3_bucket` | ex.: `memoria-viva-fotos` | Nome do bucket |
| `s3_regiao` | ex.: `sa-east-1` | Região do bucket |
| `s3_endereco` | vazio = AWS | Para Cloudflare R2, Backblaze B2 ou MinIO |

A API lê esta tabela ao ligar.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Como mudar o banco

1. Crie o próximo arquivo numerado em `migracoes/` (por exemplo, `009_...sql`).
2. Nunca edite uma migração que já foi aplicada.
3. Não use `DROP` nem `TRUNCATE` sem combinar com o grupo.
4. Rode `npm run db:migrar` e `npm test`.
5. Atualize o [`schema.sql`](schema.sql) e o [dicionário de dados](banco-memoria-viva.csv).

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Backup

O banco e as fotos andam juntos: copie os dois no mesmo horário.

```sh
mysqldump --single-transaction --routines memoria_viva > memoria_viva-$(date +%F).sql
```

O conteúdo é dado pessoal de famílias (LGPD): os backups devem ser criptografados e ter acesso restrito.

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

## Outras partes do projeto

| Parte | Pasta | Documentação |
|---|---|---|
| Visão geral do projeto | raiz | [README principal](../../README.md) |
| Front-end | `memoria-viva/src/` | [README do front-end](../src/README.md) |
| Back-end (API) | `memoria-viva/server/` | [README do back-end](../server/README.md) |

<div align="right"><a href="#readme-top">voltar ao topo</a></div>

---

<div align="center">

<br/>

Parte do projeto **Memória Viva**

</div>
