# Gateway LiteLLM para o ARTEX

Coloca um **gateway de LLM** (LiteLLM) entre o ARTEX e os provedores (Anthropic/OpenAI),
num host separado publicado em `https://litellm.calanga.dev` (IP `37.60.236.241`).

**Por quê:** a chave **real** do provedor fica só no gateway. O ARTEX usa uma **chave
virtual** revogável, com teto de gasto. Se a VPS de pentest for comprometida, vaza só a
chave virtual — você revoga e segue; a chave real nunca esteve lá.

```
ARTEX  --(https://litellm.calanga.dev + chave VIRTUAL)-->  Caddy(443) --> LiteLLM --(chave REAL)--> Anthropic/OpenAI
```

> ⚠️ A chave virtual é um segredo. Ela **não** fica em nenhum arquivo versionado — só no
> `.env` (ignorado pelo Git) ou direto na UI do ARTEX. Não cole chaves neste repositório.

---

## 1. Subir o gateway (no host `37.60.236.241`)

Pré-requisitos: registro DNS `A litellm.calanga.dev -> 37.60.236.241` e portas `80/443`
abertas (o Caddy emite o certificado Let's Encrypt sozinho).

```bash
cd deploy/litellm
cp .env.example .env     # preencha: chaves REAIS, master key, salt, senha do DB
docker compose up -d
```

Serviços: `litellm` (porta 4000, só interna), `litellm-db` (Postgres), `caddy` (80/443).
Ajuste os modelos em `config.yaml` conforme o que você usa.

## 2. Criar a chave virtual (uma vez)

Use a **master key** (do `.env` do gateway) para gerar uma chave virtual para o ARTEX:

```bash
curl -sS https://litellm.calanga.dev/key/generate \
  -H "Authorization: Bearer $LITELLM_MASTER_KEY" \
  -H "Content-Type: application/json" \
  -d '{"models":["deepseek-v4.1-flash:cloud"],"max_budget":50,"budget_duration":"30d"}'
# resposta: {"key":"sk-...."}  <- esta é a chave virtual que vai no ARTEX
```

Para revogar depois: `POST /key/delete` com `{"keys":["sk-..."]}` e a master key.

## 3. Verificar quais modelos a chave enxerga

```bash
curl -sS https://litellm.calanga.dev/v1/models \
  -H "Authorization: Bearer <chave-virtual>"
```

O(s) `id` retornado(s) é o que você coloca no campo **model** do perfil do ARTEX.

## 4. Apontar o ARTEX para o gateway

Na UI do ARTEX (*Settings → perfis de LLM*) — a chave fica no banco, nunca no Git:

> **Nome de exibição vs. id da chamada:** o rótulo visual é `deepseek-v4.1-flash`,
> mas o id enviado na requisição é `deepseek-v4.1-flash:cloud`. No perfil do ARTEX,
> o campo **Name** é o visual e o campo **Model** é o que vai na chamada.

**Opção recomendada (formato OpenAI):**
- Formato: `openai`
- Base URL: `https://litellm.calanga.dev/v1`
- API key: a **chave virtual** (`sk-...`)
- Name (visual): `deepseek-v4.1-flash`
- Model (na chamada): `deepseek-v4.1-flash:cloud` (confira o id no passo 3)

**Alternativa (formato Anthropic):**
- Formato: `anthropic`
- Base URL: `https://litellm.calanga.dev`  (endpoint `/v1/messages`)
- API key: a **chave virtual**
- Name (visual): `deepseek-v4.1-flash` · Model (na chamada): `deepseek-v4.1-flash:cloud`

> Se preferir configurar por ambiente no deploy Docker do ARTEX, use o `.env` (ignorado):
> `ARTEX_LLM_PROVIDER=openai`, `ARTEX_LLM_BASE_URL=https://litellm.calanga.dev/v1`,
> `OPENAI_API_KEY=<chave-virtual>`. Não há `ARTEX_LLM_PROXY` aqui — o gateway **não** é um
> proxy de saída; é o endpoint do modelo.

## 5. Firewall: liberar só o gateway (na VPS do ARTEX)

Como agora o ARTEX fala só com um **IP fixo**, a allowlist de egress fica trivial
(lembre: no Docker é na chain `DOCKER-USER`, não no UFW):

```bash
iptables -I DOCKER-USER -s <subnet_artex> -d 37.60.236.241 -p tcp --dport 443 -j ACCEPT
# ... (demais ACCEPTs de alvos autorizados) ...
iptables -A DOCKER-USER -s <subnet_artex> -j DROP
```

## Notas de supply-chain

As imagens `ghcr.io/berriai/litellm`, `postgres`, `caddy` são upstream. Para a mesma
garantia do build local do ARTEX, **fixe por digest** (`image: ...@sha256:<digest>`) em
vez da tag móvel `main-stable`.
