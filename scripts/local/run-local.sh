#!/usr/bin/env bash
# Chạy Tickeasy trên máy Linux với hạ tầng Docker local (bản bash của run.ps1).
#
#   scripts/local/run-local.sh start [service...]   chạy ngầm, chờ mở cổng (mặc định: bộ demo phòng chờ)
#   scripts/local/run-local.sh start --install ...  build/install trước khi chạy
#   scripts/local/run-local.sh stop [service...]    dừng (mặc định: tất cả)
#   scripts/local/run-local.sh status               service nào đang chạy
#   scripts/local/run-local.sh logs <service>       theo dõi log
#
# Service: identity catalog booking payment ticketing analytics notification api-gateway fe
# Biến môi trường: .env rồi .env.local (ghi đè host về localhost). Log và PID: .tools/run-logs.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.tools/run-logs"
mkdir -p "$LOG_DIR"

declare -A PORTS=([identity]=8081 [catalog]=8082 [booking]=8083 [payment]=8084 [ticketing]=8085
                  [analytics]=8086 [notification]=8087 [api-gateway]=8080 [fe]=3000)
ORDER=(identity catalog booking payment ticketing analytics notification api-gateway fe)
DEMO_SET=(identity catalog booking payment api-gateway fe)

load_env() {
  local f line key value
  for f in "$ROOT/.env" "$ROOT/.env.local"; do
    [[ -f $f ]] || continue
    while IFS= read -r line || [[ -n $line ]]; do
      line="${line//$'\r'/}"
      line="${line#$'\xef\xbb\xbf'}"
      [[ $line =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=(.*)$ ]] || continue
      key="${BASH_REMATCH[1]}"
      value="${BASH_REMATCH[2]}"
      value="${value#"${value%%[![:space:]]*}"}"
      value="${value%"${value##*[![:space:]]}"}"
      export "$key=$value"
    done < "$f"
  done
  [[ -n ${GATEWAY_PORT:-} ]] && PORTS[api-gateway]=$GATEWAY_PORT
  return 0
}

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

pid_alive() {
  local pid_file="$LOG_DIR/$1.pid"
  [[ -f $pid_file ]] && kill -0 "$(cat "$pid_file")" 2>/dev/null
}

check_names() {
  local s
  for s in "$@"; do
    [[ -n ${PORTS[$s]:-} ]] || { echo "Service không hợp lệ: $s" >&2; exit 1; }
  done
}

install_backend() {
  local projects=() s
  for s in "$@"; do [[ $s == fe ]] || projects+=("services/$s"); done
  ((${#projects[@]})) || return 0
  echo "Build/install: ${projects[*]} và module phụ thuộc..."
  (cd "$ROOT" && mvn -q -pl "$(IFS=,; echo "${projects[*]}")" -am -Dmaven.test.skip=true install)
}

start_one() {
  local svc=$1 port=${PORTS[$1]} log="$LOG_DIR/$1.log"
  if port_open "$port"; then
    echo "Bỏ qua $svc: cổng $port đang được dùng."
    return 1
  fi
  # exec setsid: tiến trình nền chính là service, PID ghi ra cũng là mã nhóm tiến trình để stop dừng
  # cả cây (mvn + JVM con, npm + next).
  if [[ $svc == fe ]]; then
    (cd "$ROOT/apps/web" && DEV_GATEWAY_URL="http://localhost:${PORTS[api-gateway]}" \
      exec setsid npm run dev < /dev/null > "$log" 2>&1) &
  else
    local extra=()
    [[ $svc == api-gateway ]] && extra=(env "SERVER_PORT=$port")
    (cd "$ROOT" && exec setsid "${extra[@]}" mvn -q spring-boot:run -pl "services/$svc" \
      "-Dspring-boot.run.jvmArguments=-Duser.timezone=Asia/Ho_Chi_Minh" < /dev/null > "$log" 2>&1) &
  fi
  echo $! > "$LOG_DIR/$svc.pid"
  echo "Đang khởi động $svc (cổng $port)..."
}

cmd_start() {
  local install=0 services=() s
  for s in "$@"; do [[ $s == --install || $s == -i ]] && install=1 || services+=("$s"); done
  ((${#services[@]})) || services=("${DEMO_SET[@]}")
  check_names "${services[@]}"
  if ((install)) || [[ ! -d $HOME/.m2/repository/com/tickeasy/common-web ]]; then
    install_backend "${services[@]}"
  fi
  if [[ " ${services[*]} " == *" fe "* && ! -d $ROOT/apps/web/node_modules ]]; then
    (cd "$ROOT/apps/web" && npm install)
  fi

  local pending=()
  for s in "${services[@]}"; do start_one "$s" && pending+=("$s"); done

  local deadline=$((SECONDS + 300)) failed=0
  while ((${#pending[@]})) && ((SECONDS < deadline)); do
    sleep 3
    local next=()
    for s in "${pending[@]}"; do
      if port_open "${PORTS[$s]}"; then
        printf '[OK]   %-13s http://localhost:%s\n' "$s" "${PORTS[$s]}"
      elif ! pid_alive "$s" || grep -qE 'BUILD FAILURE|APPLICATION FAILED TO START' "$LOG_DIR/$s.log"; then
        printf '[LỖI]  %-13s log: %s\n' "$s" "$LOG_DIR/$s.log"
        grep -E '\[ERROR\]|APPLICATION FAILED|Caused by:|Description:' -A2 "$LOG_DIR/$s.log" | head -15 | sed 's/^/       /'
        failed=1
      else
        next+=("$s")
      fi
    done
    pending=("${next[@]}")
  done
  for s in "${pending[@]}"; do printf '[CHỜ]  %-13s chưa mở cổng sau 5 phút, log: %s\n' "$s" "$LOG_DIR/$s.log"; done
  echo "Log: $LOG_DIR. Dừng: scripts/local/run-local.sh stop"
  return $failed
}

cmd_stop() {
  local services=("$@") s pid
  ((${#services[@]})) || services=("${ORDER[@]}")
  check_names "${services[@]}"
  for s in "${services[@]}"; do
    if pid_alive "$s"; then
      pid=$(cat "$LOG_DIR/$s.pid")
      kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
      echo "Đã dừng $s"
    fi
    rm -f "$LOG_DIR/$s.pid"
  done
}

cmd_status() {
  local s state
  for s in "${ORDER[@]}"; do
    if port_open "${PORTS[$s]}"; then state="đang chạy"; elif pid_alive "$s"; then state="đang khởi động"; else state="-"; fi
    printf '%-13s %-6s %s\n' "$s" "${PORTS[$s]}" "$state"
  done
}

load_env
action=${1:-status}
shift || true
case $action in
  start) cmd_start "$@" ;;
  stop) cmd_stop "$@" ;;
  status) cmd_status ;;
  logs) check_names "${1:?Cần tên service}"; tail -n 100 -f "$LOG_DIR/$1.log" ;;
  *) sed -n '2,12p' "$0"; exit 1 ;;
esac
