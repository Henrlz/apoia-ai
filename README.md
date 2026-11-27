# Apoia Aí 💚

Plataforma de **doações via PIX** para campanhas solidárias, integrada ao gateway de pagamentos **Juntos Se Faz** (ambiente de staging).

> Desafio técnico: Desenvolvedor Full Stack Júnior.

---

## Sumário

- [Objetivo](#objetivo)
- [Funcionalidades](#funcionalidades)
- [Tecnologias](#tecnologias)
- [Arquitetura](#arquitetura)
- [Gateway escolhido e integração](#gateway-escolhido-e-integração)
- [Como executar localmente](#como-executar-localmente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Documentação da API](#documentação-da-api)
- [Testes](#testes)
- [Segurança](#segurança)
- [Decisões técnicas e limitações](#decisões-técnicas-e-limitações)
- [Uso de inteligência artificial](#uso-de-inteligência-artificial)
- [Aplicação hospedada](#aplicação-hospedada)

---

## Objetivo

Permitir que qualquer pessoa apoie causas locais com poucos cliques: escolher uma campanha, informar o valor, pagar via PIX e acompanhar em tempo real se a doação foi confirmada. Cada campanha mostra quanto já foi arrecadado em relação à meta, considerando **apenas doações aprovadas**.

As campanhas cadastradas são **fictícias** e servem apenas para demonstração.

## Funcionalidades

**Usuário**
- Cadastro e login (JWT), com validação de senha e e-mail.
- Lista de campanhas com barra de progresso, valor arrecadado e número de doações.
- Formulário de doação com valores sugeridos, valor livre (R$ 5,00 a R$ 10.000,00) e mensagem de apoio.
- Tela do pagamento com **QR Code e PIX copia e cola**, status em destaque e **atualização automática** (polling a cada 5 s enquanto estiver pendente).
- Histórico de doações com status e total doado.
- Feedback visual para carregamento, erros de validação por campo, falhas de rede e falhas do gateway.
- Interface responsiva, com tema claro e escuro automático.

**Back-end**
- API REST com criação e consulta de pagamentos no gateway.
- Persistência em SQLite (usuários, campanhas, pagamentos e eventos de webhook).
- **Webhook** com verificação de assinatura HMAC-SHA256.
- **Máquina de estados** de pagamento: um status final não é sobrescrito por eventos atrasados.
- Validação de todas as entradas com zod; erros em formato padronizado.
- Documentação OpenAPI/Swagger em `/api/docs`.
- Testes automatizados (Vitest + Supertest).
- Docker e Docker Compose.

## Tecnologias

| Camada | Tecnologias |
|---|---|
| Front-end | React 19, TypeScript, Vite, React Router 7, `qrcode` |
| Back-end | Node.js 22, Express 5, TypeScript, zod, jsonwebtoken, bcryptjs, helmet, express-rate-limit |
| Banco de dados | SQLite (módulo nativo `node:sqlite`, sem dependência nativa para compilar) |
| Documentação | OpenAPI 3 + swagger-ui-express |
| Testes | Vitest, Supertest |
| Infra | Docker (multi-stage), Docker Compose |

## Arquitetura

```
apoia-ai/
├── backend/
│   ├── openapi.yaml               # documentação da API
│   ├── scripts/simulate-webhook.ts
│   ├── src/
│   │   ├── app.ts                 # monta o Express (dependências injetadas)
│   │   ├── server.ts              # ponto de entrada
│   │   ├── config/env.ts          # validação das variáveis de ambiente
│   │   ├── db/                    # schema SQLite + seed das campanhas
│   │   ├── gateways/              # interface PaymentGateway + Juntos Se Faz + mock
│   │   ├── middleware/            # auth, validação, rate limit, tratamento de erros
│   │   └── modules/
│   │       ├── auth/              # cadastro, login, JWT
│   │       ├── campaigns/         # campanhas e totais arrecadados
│   │       ├── payments/          # regras de pagamento + máquina de estados
│   │       └── webhooks/          # recebimento e verificação de webhooks
│   └── tests/
├── frontend/
│   └── src/
│       ├── lib/                   # cliente da API, autenticação, formatação
│       ├── components/
│       └── pages/
├── Dockerfile
└── docker-compose.yml
```

Cada módulo separa **rotas** (HTTP), **service** (regras de negócio) e **repository** (SQL). O gateway fica atrás da interface `PaymentGateway`. Por isso o restante do código não sabe se está falando com o Juntos Se Faz ou com o mock, e trocar ou adicionar um gateway (ex.: Pagsmile) exige só uma nova classe.

### Fluxo de uma doação

```
Front                     API                                   Juntos Se Faz
  │  POST /api/payments    │                                          │
  ├───────────────────────►│ 1. valida corpo + campanha               │
  │                        │ 2. grava pagamento "pending" no SQLite   │
  │                        │ 3. POST /payments ──────────────────────►│
  │                        │◄──────────── id, status, pix_code ───────┤
  │                        │ 4. salva id do gateway, status e PIX     │
  │◄───── 201 + PIX ───────┤                                          │
  │                        │                                          │
  │  GET /api/payments/:id │ (a cada 5 s enquanto "pending")          │
  ├───────────────────────►│ GET /payments/:id ──────────────────────►│
  │                        │                                          │
  │                        │◄──── POST /api/webhooks/juntosefaz ──────┤
  │                        │ valida HMAC → aplica status (se permitido)
```

Se o gateway falhar no passo 3 (fora do ar, timeout, credencial inválida), o pagamento fica registrado como `failed`, com o motivo, e o usuário recebe uma mensagem amigável (HTTP 502). Nenhuma tentativa se perde.

## Gateway escolhido e integração

**Gateway:** [Juntos Se Faz](https://www.juntosefaz.com.br/gateway), ambiente **staging**. Documentação: <https://www.juntosefaz.com.br/gateway/docs>

| Item | Como foi implementado |
|---|---|
| URL base | `https://www.juntosefaz.com.br/gateway/api/v1` (configurável em `JUNTOSEFAZ_API_URL`) |
| Autenticação | Header `Authorization: Bearer <JUNTOSEFAZ_API_TOKEN>`; o token fica só no back-end |
| Criar pagamento | `POST /payments` com `amount` (em reais), `currency: "BRL"`, `method: "pix"`, `reference` (UUID nosso, para conciliação), `description` e `metadata` |
| Consultar pagamento | `GET /payments/:id?reference=...`, feito quando o usuário abre ou atualiza um pagamento pendente |
| Simulação (staging) | O staging aceita `status` no corpo (`approved`, `declined`, `failed`, `pending`) para simular o resultado. O formulário expõe isso como **Cenário de teste** quando `ALLOW_PAYMENT_SIMULATION=true` |
| Erros | Respostas 401/403, 404, 400/413/422, 429 e 5xx, timeouts e falhas de rede são convertidos em `GatewayError` com mensagens claras |
| Valores | A API do gateway trabalha em reais (`number`); internamente tudo é guardado em **centavos (inteiro)**, para evitar erros de ponto flutuante |

Código: [`backend/src/gateways/juntosefaz.gateway.ts`](backend/src/gateways/juntosefaz.gateway.ts)

### Webhook

O endpoint é `POST /api/webhooks/juntosefaz`.

A documentação pública do staging **não descreve o formato nem a assinatura dos webhooks**. Por isso adotei uma convenção comum de mercado e a deixei isolada em um único arquivo, para ajustar facilmente quando o formato oficial for conhecido:

- Corpo: `{ "event": "payment.updated", "id": "<id no gateway>", "status": "approved" }`
- Header: `X-Juntosefaz-Signature: sha256=<HMAC-SHA256 do corpo bruto com JUNTOSEFAZ_WEBHOOK_SECRET>`
- A assinatura é comparada em tempo constante (`timingSafeEqual`).
- Todo evento autenticado é gravado em `webhook_events` (auditoria), inclusive os ignorados.
- O status só muda se a transição for válida (ex.: `approved` → `pending` é ignorado).

Para **simular o gateway confirmando um pagamento** localmente:

```bash
cd backend
npm run webhook:simulate -- <gatewayPaymentId> approved
```

O `gatewayPaymentId` aparece na tela do pagamento, na seção "Ambiente de testes".

### Modo mock

Com `PAYMENT_GATEWAY=mock`, a aplicação roda **sem credenciais**, usando um gateway em memória que imita o staging. Nesse modo, pagamentos pendentes são aprovados automaticamente após cerca de 15 s, o que permite ver o polling funcionando. Os testes automatizados também usam esse mock.

## Como executar localmente

### Pré-requisitos

- **Node.js 22.13+** (usa o módulo nativo `node:sqlite`), **ou** Docker.
- Token de staging do Juntos Se Faz (crie uma conta em <https://www.juntosefaz.com.br/gateway/conta>). Sem token, use `PAYMENT_GATEWAY=mock`.

### Opção 1: Docker Compose

```bash
cp .env.example .env          # preencha JWT_SECRET e JUNTOSEFAZ_API_TOKEN
docker compose up --build
```

Acesse <http://localhost:3333>. A API e o front são servidos pelo mesmo container, e o banco fica no volume `apoia-data`.

### Opção 2: Node.js (desenvolvimento)

```bash
cp .env.example .env          # preencha JWT_SECRET e JUNTOSEFAZ_API_TOKEN (ou use PAYMENT_GATEWAY=mock)
npm run install:all

# terminal 1: API em http://localhost:3333
npm run dev:api

# terminal 2: front em http://localhost:5173 (com proxy para /api)
npm run dev:web
```

Abra <http://localhost:5173>, crie uma conta e faça uma doação.

### Comandos úteis

| Comando (na raiz) | O que faz |
|---|---|
| `npm test` | Roda os testes do back-end |
| `npm run typecheck` | Checagem de tipos do back-end e do front-end |
| `npm run build` | Build de produção dos dois projetos |

## Variáveis de ambiente

Todas são validadas na inicialização: a API **não sobe** com configuração inválida e informa qual variável está errada. Veja o [`.env.example`](.env.example).

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `JWT_SECRET` | sim | | Segredo do JWT (mín. 32 caracteres) |
| `JWT_EXPIRES_IN` | não | `8h` | Validade do token de sessão |
| `PORT` | não | `3333` | Porta da API |
| `DATABASE_PATH` | não | `./data/apoia-ai.db` | Arquivo SQLite |
| `CORS_ORIGIN` | não | `http://localhost:5173` | Origens permitidas (separadas por vírgula) |
| `PAYMENT_GATEWAY` | não | `mock` | `juntosefaz` ou `mock` |
| `JUNTOSEFAZ_API_URL` | não | URL do staging | URL base da API do gateway |
| `JUNTOSEFAZ_API_TOKEN` | se `juntosefaz` | | Token Bearer do staging |
| `JUNTOSEFAZ_WEBHOOK_SECRET` | não | | Segredo HMAC dos webhooks (sem ele, o endpoint responde 503) |
| `JUNTOSEFAZ_TIMEOUT_MS` | não | `10000` | Timeout das chamadas ao gateway |
| `ALLOW_PAYMENT_SIMULATION` | não | `true` | Habilita o "Cenário de teste" no formulário |
| `STATIC_DIR` | não | | Pasta do build do front (usada no Docker) |

## Documentação da API

Com a API rodando, acesse **<http://localhost:3333/api/docs>** (Swagger UI) ou `/api/openapi.json`. A especificação está em [`backend/openapi.yaml`](backend/openapi.yaml).

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| `GET` | `/api/health` | | Saúde da API |
| `GET` | `/api/config` | | Configuração pública (gateway, simulação habilitada) |
| `POST` | `/api/auth/register` | | Cria conta |
| `POST` | `/api/auth/login` | | Login (retorna JWT) |
| `GET` | `/api/auth/me` | ✔ | Usuário autenticado |
| `GET` | `/api/campaigns` | | Campanhas com totais |
| `GET` | `/api/campaigns/:id` | | Detalhe da campanha |
| `POST` | `/api/payments` | ✔ | Cria doação (cobrança PIX no gateway) |
| `GET` | `/api/payments` | ✔ | Histórico do usuário + total aprovado |
| `GET` | `/api/payments/:id` | ✔ | Consulta um pagamento (sincroniza com o gateway se pendente) |
| `POST` | `/api/webhooks/juntosefaz` | HMAC | Notificação de status do gateway |

Formato de erro, igual em toda a API:

```json
{ "error": { "code": "validation_error", "message": "Alguns campos estão inválidos",
             "details": [{ "field": "amount", "message": "O valor mínimo é R$ 5,00" }] } }
```

## Testes

```bash
cd backend && npm test
```

São 39 testes, cobrindo:
- **Auth:** cadastro, login, e-mail duplicado, validações, mensagem genérica em credencial inválida, token inválido, JSON malformado.
- **Pagamentos:** criação, consulta, sincronização com o gateway, simulação de cenários, validações de valor e casas decimais, autorização (um usuário não vê o pagamento de outro), gateway fora do ar (pagamento marcado como `failed` + HTTP 502), histórico e totais.
- **Webhooks:** assinatura válida e inválida, ausência de assinatura, não regressão de status, pagamento desconhecido, payload inválido, segredo não configurado.
- **Cliente Juntos Se Faz:** formato da requisição (valor em reais, header Bearer), mapeamento de erros HTTP, falha de rede, resposta inválida.
- **Regras puras:** máquina de estados e conversão para centavos.

## Segurança

- **Credenciais** só em variáveis de ambiente (`.env` no `.gitignore`); o token do gateway nunca chega ao front-end nem aparece em logs.
- **Senhas** com bcrypt; login com tempo de resposta uniforme e mensagem genérica, para evitar enumeração de e-mails.
- **JWT** com algoritmo fixo (`HS256`), expiração e verificação de que o usuário ainda existe.
- **Validação** de todas as entradas com zod (tipos, limites, casas decimais, tamanho de texto) e limite de tamanho do corpo (16 KB).
- **Autorização:** pagamentos são sempre filtrados pelo dono; IDs são UUID (não sequenciais) e "não encontrado" e "não é seu" respondem igual (404).
- **Rate limiting** em login/cadastro e na criação de pagamentos.
- **Webhook autenticado** por HMAC com comparação em tempo constante.
- **Headers de segurança** com helmet (CSP, `nosniff`, `frame-ancestors` etc.) e CORS restrito.
- Erros inesperados retornam 500 genérico, sem stack trace.
- Container roda como usuário sem privilégios (`node`).

## Decisões técnicas e limitações

- **SQLite via `node:sqlite`:** zero configuração, sem dependência nativa para compilar e suficiente para o escopo. Como o acesso a dados está isolado em repositories, migrar para PostgreSQL seria localizado.
- **Pagamento gravado antes de chamar o gateway:** garante rastreabilidade mesmo quando a chamada falha.
- **Staging simulado:** segundo a própria documentação, o staging do Juntos Se Faz não persiste dados, e a consulta `GET /payments/:id` apenas ecoa o ID com status `pending`. Por isso a confirmação de um PIX pendente acontece via **webhook** (ou pelo script de simulação). A máquina de estados garante que essa consulta "ecoada" não desfaça uma aprovação.
- **Somente PIX:** é o único método exemplificado na documentação do staging.
- **JWT no `localStorage`:** escolha simples para o escopo. Em produção, eu avaliaria cookie `httpOnly` + `SameSite` para reduzir a superfície de XSS.
- **Melhorias futuras:** integração com o Pagsmile (nova implementação de `PaymentGateway`), expiração automática de PIX, área administrativa de campanhas, testes de front-end (Testing Library/Playwright) e CI.

## Uso de inteligência artificial

Este projeto foi desenvolvido **com auxílio de IA**, conforme permitido pelo desafio.

**Ferramenta:** Claude Code (Anthropic), agente de programação no VS Code/terminal, com o modelo Claude Opus 5.5.

**Em quais etapas foi usada:**
- Leitura e resumo da documentação do gateway Juntos Se Faz.
- Proposta de arquitetura e estrutura de pastas.
- Geração do código do back-end (API, integração com o gateway, webhook, autenticação, validações), do front-end (páginas, componentes, estilos), dos testes automatizados, do Dockerfile/Compose, do OpenAPI e deste README.
- Execução dos testes, de um teste de ponta a ponta em navegador headless e de uma chamada real ao staging do gateway, para validar o tratamento de erros.

**Finalidade:** acelerar a escrita de código repetitivo (boilerplate, validações, estilos, documentação) e servir de apoio na pesquisa da documentação do gateway, para concentrar o tempo nas decisões de arquitetura, regras de negócio e segurança.

**Como o código foi revisado, validado e testado:**
- 39 testes automatizados (`npm test`) e checagem de tipos (`npm run typecheck`) no back e no front.
- Teste manual do fluxo completo: cadastro → doação → PIX → confirmação via webhook e via polling → histórico, em desktop e mobile.
- Chamada real à API de staging do Juntos Se Faz, confirmando o formato de autenticação e o tratamento do erro `invalid_token`.
- <!-- TODO (candidato): descreva aqui, com suas palavras, como VOCÊ revisou o código: o que leu, o que alterou, o que testou manualmente e o que aprendeu. -->

O candidato revisou o código e é capaz de explicar todas as decisões técnicas, a arquitetura e as regras de negócio aqui descritas.

## Aplicação hospedada

Ainda não hospedada. A aplicação pode ser executada localmente com `docker compose up --build` (veja [Como executar localmente](#como-executar-localmente)).
