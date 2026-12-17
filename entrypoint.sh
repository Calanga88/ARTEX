#!/bin/sh
# ARTEX container entrypoint.
#
# Garante o navegador do Playwright (Chromium) ANTES de iniciar o ARTEX e então
# delega ao start.sh (que mantém o processo no ar / reinícios de 1-clique).
#
# Por que aqui e não no Dockerfile:
#   - As libs de SISTEMA do Chromium já vêm na imagem (playwright install-deps no build).
#   - O BINÁRIO do Chromium é grande e, no build, o Playwright às vezes o busca em
#     storage.googleapis.com (Google), que dá timeout em alguns provedores. Baixar no
#     1º boot, com destino no volume persistente (/root/.cache/ms-playwright → pwcache),
#     evita travar o build e só baixa uma vez: recriações/rebuilds reaproveitam o volume.
#   - O download NÃO é fatal: se falhar, o ARTEX sobe mesmo assim; o browser do agente
#     fica indisponível até um próximo boot conseguir baixar.
set -u

echo "[entrypoint] Verificando o Chromium do Playwright (no-op se já estiver no volume)…"
export NODE_OPTIONS=--dns-result-order=ipv4first
export PLAYWRIGHT_DOWNLOAD_CONNECTION_TIMEOUT=600000

i=1
while [ "$i" -le 5 ]; do
	# idempotente: se já instalado, retorna rápido sem baixar.
	if playwright install chromium; then
		break
	fi
	echo "[entrypoint] install do Chromium falhou (tentativa $i/5); novo retry em 15s…" >&2
	i=$((i + 1))
	sleep 15
done

# Mesmo que o download tenha falhado, segue em frente: o ARTEX sobe e o browser
# será tentado de novo no próximo boot.
exec /app/start.sh "$@"
