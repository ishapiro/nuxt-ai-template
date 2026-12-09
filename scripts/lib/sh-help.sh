# Sourced by the npm-script shell files: `--help` / `-h` anywhere prints the calling script's
# header comment and exits 0, before the script does anything. The bash twin of cli-help.mjs.
exit_on_help() {
  local script="$1"
  shift
  for arg in "$@"; do
    case "$arg" in
      -h|--help)
        sed -n '2,/^[^#]/s/^# \{0,1\}//p' "$script"
        exit 0
        ;;
    esac
  done
}
