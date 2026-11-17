#!/usr/bin/env bash
# Runs the dev infrastructure (infra/compose) on this machine with Docker.
# Configuration: infra/compose/.env (copy from .env.example on first use).
#
#   scripts/infra-local.sh up      start everything, wait until healthy, then init data
#   scripts/infra-local.sh down    stop containers, keep data
#   scripts/infra-local.sh status  show containers and health
#   scripts/infra-local.sh logs [service]
#   scripts/infra-local.sh init    create Mongo replica set, Kafka topics, MinIO buckets
#   scripts/infra-local.sh reset   delete containers AND data volumes (asks first)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
compose_dir="$root/infra/compose"
compose() { docker compose --project-directory "$compose_dir" -f "$compose_dir/compose.yaml" "$@"; }

if [ ! -f "$compose_dir/.env" ]; then
  echo "Thiếu infra/compose/.env. Sao chép infra/compose/.env.example thành .env rồi thay các giá trị CHANGE_ME." >&2
  exit 1
fi

case "${1:-up}" in
  up)
    compose up -d --wait
    bash "$root/infra/scripts/init-data.sh"
    compose ps
    ;;
  down) compose stop ;;
  status) compose ps ;;
  logs) shift; compose logs -f --tail=200 "$@" ;;
  init) bash "$root/infra/scripts/init-data.sh" ;;
  reset)
    read -r -p "Xóa toàn bộ container và dữ liệu hạ tầng local? Gõ 'yes' để tiếp tục: " answer
    [ "$answer" = "yes" ] && compose down -v
    ;;
  *) sed -n '2,10p' "$0"; exit 1 ;;
esac
