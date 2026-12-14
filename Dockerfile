# syntax=docker/dockerfile:1
#
# Build multi-stage: compila TUDO a partir do código-fonte deste repositório.
# Nenhum binário pré-compilado é copiado de fora, e nenhuma imagem de aplicação
# pronta é reutilizada. As únicas coisas que entram prontas são as imagens-base
# oficiais (node / golang / python) — renove-as com `docker build --pull`.

# ── Stage 1: frontend estático (Next export) ─────────────────────────────
FROM node:20-bookworm AS frontend
WORKDIR /src/web
# Instala as dependências a partir do lockfile (npm ci = install reprodutível).
COPY web/package.json web/package-lock.json ./
RUN npm ci
# Código do frontend e geração do export estático (web/out).
COPY web/ ./
RUN npm run build:static

# ── Stage 2: binário Go com o frontend embutido ──────────────────────────
FROM golang:1.26-bookworm AS gobuild
WORKDIR /src
ARG TARGETOS
ARG TARGETARCH
ARG ARTEX_BUILD_VERSION=docker
# Baixa os módulos primeiro (camada em cache); go.sum garante os checksums
# de todas as dependências — nada fora do que está travado no repositório entra.
COPY go.mod go.sum ./
# O proxy padrão (proxy.golang.org) serve os zips a partir de storage.googleapis.com,
# cujos IPs (Google) são inalcançáveis a partir de alguns provedores (dial ... i/o
# timeout, inclusive em IPv4). Usa-se o mirror goproxy.cn (CDN global, fora do Google),
# com fallback para o proxy oficial e, por último, acesso direto ao VCS.
# O laço ainda cobre qualquer intermitência de rede do mirror.
ENV GOPROXY=https://goproxy.cn,https://proxy.golang.org,direct
RUN for i in 1 2 3 4 5; do go mod download && exit 0; \
      echo "go mod download retry $i"; sleep 15; done; exit 1
# Fonte completo do projeto.
COPY . .
# Export estático do stage anterior -> ponto de embed (//go:embed webui/dist,
# compilado apenas com a tag `embedui`).
COPY --from=frontend /src/web/out ./server/webui/dist
# Compilação estática (CGO desabilitado), cruzando para o alvo do build quando
# o buildx informar TARGETOS/TARGETARCH.
RUN CGO_ENABLED=0 GOOS=${TARGETOS:-linux} GOARCH=${TARGETARCH:-amd64} \
    go build -tags embedui -trimpath \
      -ldflags "-s -w -buildid= -X main.version=${ARTEX_BUILD_VERSION}" \
      -o /out/artex ./cmd/artex

# ── Stage 3: imagem de runtime ───────────────────────────────────────────
FROM python:3.12-slim-bookworm
# Ferramentas comuns: ripgrep / curl / vim, mais um conjunto de utilitários de recon.
# Node vem do NodeSource 20.x (o nodejs do apt no bookworm é 18, e o Playwright exige >=20).
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates ripgrep curl wget vim git jq unzip \
      dnsutils iputils-ping netcat-openbsd inetutils-telnet whois nmap \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*
# Pré-instala o Playwright MCP e CLI (global, via npm) e as libs de SISTEMA do
# Chromium (via apt — rápido e fora do Google). O BINÁRIO do Chromium NÃO é baixado
# aqui: o download fica no entrypoint, na 1ª subida, e é persistido no volume pwcache
# (/root/.cache/ms-playwright). Assim o build não trava no timeout do Google ao buscar
# o chrome-headless-shell, e um deploy novo ainda sobe com o browser pronto (1x download).
RUN export NODE_OPTIONS=--dns-result-order=ipv4first \
    && npm install -g @playwright/mcp@latest @playwright/cli@latest playwright@latest \
    && playwright-cli --help \
    && apt-get update \
    && playwright install-deps chromium \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Binário recém-compilado no stage gobuild (nenhum dist/<arch>/artex pré-pronto).
COPY --from=gobuild /out/artex /app/artex
# Script de daemon: relança o processo conforme o código de saída (update de 1 clique)
# e repassa o SIGTERM para o artex (docker stop só sinaliza o PID 1).
COPY start.sh /app/start.sh
# entrypoint: garante o Chromium (download só na 1ª vez, persistido no volume) e então
# delega ao start.sh (que mantém o artex no ar e trata os reinícios). Ver entrypoint.sh.
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/artex /app/start.sh /app/entrypoint.sh
COPY skills/ /app/skills/
# data/ (SQLite + jwt.key) — ponto de persistência.
VOLUME ["/app/data"]
EXPOSE 8787 8788
ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["-addr", ":8787", "-proxy", ":8788"]
