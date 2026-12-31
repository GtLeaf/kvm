#!/bin/zsh -f
# Finder may start Terminal in the home directory with a minimal PATH.
set -eu
cd -- "${0:A:h}/ui"

path+=(/opt/homebrew/bin /usr/local/bin)
if ! node -e 'process.exit(parseInt(process.versions.node) >= 22 ? 0 : 1)' 2>/dev/null; then
  path=("${NVM_DIR:-$HOME/.nvm}"/versions/node/v22.*/bin(NnOn)
        /opt/homebrew/opt/node@22/bin /usr/local/opt/node@22/bin
        "${path[@]}")
fi
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  print -u2 '请先安装 Node.js 22 和 npm。使用 Homebrew 可运行 brew install node@22'
  exit 1
fi

if (( $# > 1 )); then
  print -u2 '用法  ./Start-KVM.command [KVM_IP[:端口]]'
  exit 1
fi
if (( $# == 0 )); then
  read -r 'kvm?请输入 KVM 的 Tailscale IPv4（例如 100.64.0.1）> '
else
  kvm=$1
fi
exec node dev-mac.mjs "$kvm"
