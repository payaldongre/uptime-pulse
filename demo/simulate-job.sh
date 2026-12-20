#!/usr/bin/env bash
# simulate-job.sh - sends recurring heartbeats to a Heartbeat Monitor ping URL.
# Works on Linux, macOS, and Git Bash on Windows; only requires bash and curl.

set -u

DEFAULT_INTERVAL_SECONDS=60
DEFAULT_PING_COUNT=0

usage() {
  cat <<'EOF'
Usage: demo/simulate-job.sh <ping-url> [interval-seconds] [ping-count]

Sends periodic pings to a Heartbeat Monitor ping URL so you can watch the job
turn "up" on the dashboard. Stop it at any time with Ctrl+C.

Arguments:
  ping-url          Full ping URL copied from the job's detail panel
                    (for example http://localhost:5000/ping/<token>)
  interval-seconds  Seconds between pings (default: 60)
  ping-count        Number of pings to send before exiting; 0 means keep
                    running until interrupted (default: 0)

Options:
  -h, --help        Show this help message and exit

Environment:
  PING_URL          Ping URL to use when it is not passed as an argument

Examples:
  ./demo/simulate-job.sh http://localhost:5000/ping/abc123
  ./demo/simulate-job.sh http://localhost:5000/ping/abc123 5 12

Exit status:
  0  all pings succeeded, or the script was stopped cleanly with Ctrl+C
  1  invalid arguments, missing curl, or one or more pings failed
EOF
}

fail_usage() {
  echo "Error: $1" >&2
  echo >&2
  usage >&2
  exit 1
}

is_whole_number() {
  case "$1" in
    ''|*[!0-9]*) return 1 ;;
    *) return 0 ;;
  esac
}

# Parse options first so --help works even without a URL.
if [ "$#" -gt 0 ]; then
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
  esac
fi

if [ "$#" -gt 3 ]; then
  fail_usage "Too many arguments."
fi

PING_URL_ARG="${1:-${PING_URL:-}}"
INTERVAL_SECONDS="${2:-$DEFAULT_INTERVAL_SECONDS}"
PING_COUNT="${3:-$DEFAULT_PING_COUNT}"

if [ -z "$PING_URL_ARG" ]; then
  fail_usage "A ping URL is required. Copy it from the job's detail panel or pass it as the first argument."
fi

case "$PING_URL_ARG" in
  http://*|https://*) ;;
  *) fail_usage "Ping URL must start with http:// or https://" ;;
esac

if ! is_whole_number "$INTERVAL_SECONDS" || [ "$INTERVAL_SECONDS" -lt 1 ]; then
  fail_usage "interval-seconds must be a whole number of at least 1."
fi

if ! is_whole_number "$PING_COUNT"; then
  fail_usage "ping-count must be a whole number of 0 or more."
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "Error: curl is required but was not found on your PATH." >&2
  exit 1
fi

stop_requested=0
sleep_pid=""

# Ctrl+C / termination interrupts the wait between pings and stops cleanly.
handle_stop() {
  stop_requested=1
  if [ -n "$sleep_pid" ]; then
    kill "$sleep_pid" 2>/dev/null
  fi
  echo
  echo "Stop requested, finishing up..."
}
trap handle_stop INT TERM

sent=0
failures=0

echo "Pinging $PING_URL_ARG"
if [ "$PING_COUNT" -eq 0 ]; then
  echo "Sending a ping every ${INTERVAL_SECONDS}s until stopped (Ctrl+C)."
else
  echo "Sending ${PING_COUNT} ping(s), ${INTERVAL_SECONDS}s apart."
fi
echo

while [ "$stop_requested" -eq 0 ]; do
  sent=$((sent + 1))

  # -sS hides the progress meter but still shows connection errors; %{http_code}
  # prints the HTTP status so non-2xx responses can be reported as failures.
  http_code="$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$PING_URL_ARG")"
  curl_exit=$?

  ping_ok=0
  if [ "$curl_exit" -eq 0 ]; then
    case "$http_code" in
      2[0-9][0-9]) ping_ok=1 ;;
    esac
  fi

  if [ "$ping_ok" -eq 1 ]; then
    printf '[%s] Ping %d: OK (HTTP %s)\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$sent" "$http_code"
  else
    failures=$((failures + 1))
    printf '[%s] Ping %d: FAILED (HTTP %s, curl exit %d)\n' \
      "$(date '+%Y-%m-%d %H:%M:%S')" "$sent" "${http_code:-000}" "$curl_exit" >&2
  fi

  # Stop after the requested number of pings (0 means run until interrupted).
  if [ "$PING_COUNT" -gt 0 ] && [ "$sent" -ge "$PING_COUNT" ]; then
    break
  fi

  if [ "$stop_requested" -eq 0 ]; then
    # Sleep in the background so Ctrl+C or a termination signal interrupts the
    # wait immediately instead of waiting for the full interval to finish.
    sleep "$INTERVAL_SECONDS" &
    sleep_pid=$!
    wait "$sleep_pid" 2>/dev/null || true
    sleep_pid=""
  fi
done

echo
if [ "$failures" -eq 0 ]; then
  echo "Finished: $sent ping(s) sent successfully."
  exit 0
fi

echo "Finished: $failures of $sent ping(s) failed." >&2
exit 1
