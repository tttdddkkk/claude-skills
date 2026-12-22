#!/usr/bin/env bash
# 使い方: create.sh <名前> [ブランチ名]
#   最新の既定ブランチから .claude/worktrees/<名前> にワークツリーを作り、依存を入れる。
#   作成前に、たまったワークツリーを知らせる（削除はしない）。
#   ブランチ名を省略すると feature/<名前> になる。
#   最後の行に「WORKTREE_PATH=<絶対パス>」を出力する。
set -euo pipefail

ALERT_THRESHOLD=5

die() { echo "エラー: $*" >&2; exit 1; }

name="${1:-}"
[ -n "$name" ] || die "名前を指定してください（例: create.sh add-login）"
[[ "$name" =~ ^[A-Za-z0-9._-]+$ ]] || die "名前に使えるのは英数字と . _ - だけです: $name"
branch="${2:-feature/$name}"
git check-ref-format --branch "$branch" >/dev/null 2>&1 || die "ブランチ名として使えません: $branch"

root="$(git rev-parse --show-toplevel 2>/dev/null)" || die "git リポジトリの中で実行してください"
# ワークツリーの中から呼ばれても、元のリポジトリを基準にする
common="$(cd "$root" && git rev-parse --path-format=absolute --git-common-dir)"
# サブモジュールなどでは .git が作業ツリーの直下に無く、元のリポジトリの場所を決められない
[ "$(basename "$common")" = ".git" ] || die "サブモジュールなど、.git が作業ツリーの直下に無いリポジトリには対応していません: $common"
root="$(dirname "$common")"
cd "$root"

wt_dir="$root/.claude/worktrees"
path="$wt_dir/$name"

# 1. 既定ブランチを最新にする
out="$(git fetch --prune origin 2>&1)" || die "git fetch origin に失敗しました:
$out"
# origin/HEAD が無い（リモートを後から足した）リポジトリでは失敗するので、下のフォールバックへ進める
default="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##')" || default=""
if [ -z "$default" ]; then
  if git show-ref --verify --quiet refs/remotes/origin/main; then default=main
  elif git show-ref --verify --quiet refs/remotes/origin/master; then default=master
  else die "origin の既定ブランチが分かりません"
  fi
fi
base="origin/$default"

# 2. たまったワークツリーを知らせる
existing=()
while IFS= read -r line; do
  case "$line" in
    "worktree $wt_dir/"*) existing+=("${line#worktree }") ;;
  esac
done < <(git worktree list --porcelain)

stale=()
for p in "${existing[@]+"${existing[@]}"}"; do
  b="$(git -C "$p" symbolic-ref --quiet --short HEAD 2>/dev/null || true)"
  [ -n "$b" ] || continue
  reason=""
  # 作ってから1コミットも積んでいないブランチは、起点の祖先なので「マージ済み」と見なさない。
  # 既定ブランチを取り込んだだけの場合も同じなので、reflog にコミットの記録があるときだけ判定する
  commits="$(git reflog show --format=%gs "refs/heads/$b" 2>/dev/null | grep -cE '^(commit|cherry-pick|revert|am)( \(|:)' || true)"
  if [ "${commits:-0}" -ge 1 ] && git merge-base --is-ancestor "$b" "$base" 2>/dev/null; then
    reason="$base にマージ済み"
  fi
  if [ -z "$reason" ] && [ "$(git for-each-ref --format='%(upstream:track)' "refs/heads/$b")" = "[gone]" ]; then
    reason="push 先のブランチが削除済み（スカッシュマージ後の可能性）"
  fi
  [ -n "$reason" ] || continue
  [ -z "$(git -C "$p" status --porcelain 2>/dev/null)" ] || reason="$reason【未コミットの変更あり】"
  stale+=("$p ($b): $reason")
done

if [ "${#existing[@]}" -ge "$ALERT_THRESHOLD" ] || [ "${#stale[@]}" -gt 0 ]; then
  echo "【お知らせ】ワークツリーがたまっています（現在 ${#existing[@]} 個、しきい値 $ALERT_THRESHOLD 個）"
  for p in "${existing[@]+"${existing[@]}"}"; do echo "  - $p"; done
  if [ "${#stale[@]}" -gt 0 ]; then
    echo "  うち、片付けてよさそうなもの:"
    for s in "${stale[@]}"; do echo "  - $s"; done
  fi
  echo "  削除は自動では行いません。不要なら git worktree remove <パス> で削除してください。"
  echo
fi

# 3. 作成
[ ! -e "$path" ] || die "既に存在します: $path"
git show-ref --verify --quiet "refs/heads/$branch" && die "ブランチが既に存在します: $branch"

# .claude/worktrees が元のリポジトリで未追跡ファイルとして見えないようにする（ローカルのみ。コミットしない）
if ! git check-ignore -q "$wt_dir/" 2>/dev/null; then
  exclude="$common/info/exclude"
  mkdir -p "$(dirname "$exclude")"
  echo "/.claude/worktrees/" >> "$exclude"
  echo "（.claude/worktrees/ を .git/info/exclude に追加しました）"
fi

mkdir -p "$wt_dir"
out="$(git worktree add --no-track -b "$branch" "$path" "$base" 2>&1)" \
  || die "git worktree add に失敗しました:
$out"
echo "作成: $path（ブランチ $branch、起点 $base）"

# 4. 依存を入れる（lockfile で判定。無ければ何もしない）
cd "$path"
install=""
if   [ -f pnpm-lock.yaml ];    then install="pnpm install --frozen-lockfile"
elif [ -f yarn.lock ]; then
  if [ -f .yarnrc.yml ]; then install="yarn install --immutable"; else install="yarn install --frozen-lockfile"; fi
elif [ -f bun.lock ] || [ -f bun.lockb ]; then install="bun install --frozen-lockfile"
elif [ -f package-lock.json ]; then install="npm ci"
fi

if [ -n "$install" ]; then
  echo "依存を導入: $install"
  if ! $install; then
    echo "警告: 依存の導入に失敗しました。ワークツリーは作成済みです。" >&2
  fi
else
  echo "依存の導入: 対応する lockfile が無いため行いませんでした"
fi

echo "WORKTREE_PATH=$path"
