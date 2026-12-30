# claude-skills

[Claude Code](https://claude.com/claude-code) 用のカスタムスキル集。

繰り返し発生する作業を、都度プロンプトで指示するのではなく、手順そのものを定義して再利用できる形にしたもの。

## 収録スキル

### `pdf-booklet`

Markdown 原稿とデザインテンプレートから冊子 PDF を生成する。

Markdown の解釈（章扉・Q&A・POINT/HINT/COLUMN カード・表への変換）とページネーションは `lib/engine.py` が全テンプレート共通で担当し、テンプレート側は見た目だけを持つ構成。生成して終わりにせず、主要ページを画像プレビューして崩れを確認してから確定する。

出力例（画像）・記法の一覧・原稿の書き方は [`pdf-booklet/README.md`](pdf-booklet/README.md) を参照。

同梱テンプレート:

- `soft-ui-chapter-color` — 章ごとに色が変わる柔らかめのデザイン
- `stencil-mono` — モノクロ印刷を想定したテンプレート

### `pdf-booklet-template-designer`

`pdf-booklet` 用の新しいテンプレート（`style.css` / `template.json`）を作成する。要望をヒアリングし、HTML 契約仕様に沿って設計して、実際にビルド・プレビューまで行う。

### `skill-creator`

新しいスキルの `SKILL.md` を作成する。質問攻めから始めず、まず推測込みのたたき台を出し、推測箇所を明示して確認を取る方針。スキル化すべきでないケース（一度きりの作業、恒久的な好み、自動発火）の判定も含む。

### `deep-investigation`

コードベース調査・技術調査を、検証済みの根拠と反証済みの仮説に基づいて行う。

事実収集の段階では結論を書かず、仮説は最低2つ立て、裏付けより先に反証を探す — という順序を手順として固定している。所見には `[確認]` / `[推定]` / `[未確認]` のラベルと出典（`file:line` / 実行コマンド / そのセッションで取得した URL）を必須とし、ラベルを付けられない文は報告に書かない。

調査タイプに応じて参照ファイルを読み分ける:

- `references/codebase.md` — 事実収集の5方向、静的検索で拾えない参照、影響範囲の段階分け
- `references/tech-research.md` — 一次/二次ソースの分類、「できない」の検証条件、技術選定の報告形式

### `dev-setup`

リポジトリの開発環境設定（`.gitignore` / `.editorconfig` / フォーマッター / リンター / 型チェック / Git hooks / CI / 依存自動更新 / PR テンプレート）を、既存リポジトリの検出結果に基づいて必要な分だけ導入する。

`package.json` や lockfile を読めば分かることは質問せず、判別できなかった項目だけを一度にまとめて聞く。厳格度（最小限 / 標準 / 厳格）を縦軸にした決定表で導入対象を決めるため、指定なしに「全部入り」にはならない。設定ファイルを置いて終わりにせず、実際にコマンドを走らせて既存コードで通ることまで確認する。記録には、何を入れたかだけでなく**何をあえて入れなかったか**も残す（次に触った人が、一度見送った設定を「足りない」と判断して再導入するのを防ぐため）。

- `references/catalog.md` — 決定表と、ツール選定の判断基準（Biome か Prettier + ESLint か、Renovate か Dependabot か）
- `references/ci-recipes.md` — GitHub Actions の構成パターンと、CI 時間・コストを抑える書き方
- `assets/` — 各設定ファイルの雛形

導入対象のひとつに `comment-lint` がある。実体は `comment-review` スキルが持ち、`dev-setup` はそこからコピーして pre-commit と CI に組み込む役割だけを担う。

### `pr-description`

PR の説明文を書く。PR の作成・更新コマンドは実行せず、本文の生成に限定する（公式の `/commit-push-pr` と併用する想定）。

説明文を、レビュワー向けの前半（What / Why、目安15行以内）とレビュー材料の後半（影響範囲 / 検証 / 既知の制約）に層を分ける。読者が二種類いて必要な粒度が異なるため、分量を削るのではなく層を分けて解決する。

**作業の経緯を書かない**ことを禁止事項として明示している。試行錯誤の記録が載ると、結論と経緯を切り分ける作業がレビュワーに押しつけられるため。不採用案も同様に書かない。提出前チェックで、時系列を表す語（当初、最終的に、〜が判明した）と AI とのやり取りへの言及が残っていないかを確認する。

PR テンプレートがあれば見出し構成はそちらに従い、本スキルの基準は各見出しの中身に適用する。

### `comment-review`

コード内コメントを「検証すべき主張」として扱い、機械判定とAIによる実装一致検証の2層で精査する。

AI はコメントを疑わずに読み、設計書や Figma より優先して実装の根拠にする。そのためコメントの嘘・推測・感想はそのまま誤った実装を生む。さらにコメントは lint も型チェックもテストも通らないため、コードベース内で唯一「検証されない仕様書」になっている。

3層に分けて、安い工程から実行する。

| 層 | 実行タイミング | 手段 | ブロックするか |
| --- | --- | --- | --- |
| A. 機械判定 | pre-commit / CI | `scripts/comment-lint.mjs` | する |
| B. 一致検証 | pre-push / CI / レビュー時 | このスキル（AI判断） | しない（報告のみ） |
| C. 全体レビュー | Bの後 | 通常のレビュー | — |

層Aは正規表現で確定判定できるものだけを扱う（依存パッケージなし、Node 単体で動く）。重大度は導入先の `comment-lint.config.json` で調整でき、正当なコメントにも一致しうる4ルールは既定を warning にしてある。層Bは**報告だけを行い、コメントもコードも修正しない** — どちらが正しいかは人間が決める、という分担を手順として固定している。

- `references/severity.md` — error / warning の判断軸
- `references/comment-rules.md` — 残してよいコメントの条件
- `references/consistency-check.md` — 一致検証の手順（層B）
- `references/lint-rules.md` — ルール一覧、設定キー、機械判定の限界
- `references/review-checklist.md` — 人間向けレビュー観点
- `assets/agent-rules.md` — `CLAUDE.md` / `AGENTS.md` 貼り付け用の規約スニペット

### `figma-impl-init` / `figma-impl`

Figma からの実装で、Figma 通りにならない問題に対処する2スキル。初期化と実装を分けてある（実装スキルに初期化を混ぜると、毎回発火判定が走って判断が引きずられる）。

問題を3つに分けて扱う。**A: Figma に存在しない情報**（hover、中間ブレークポイント、テキスト溢れ）は `figma-impl-init` で既定値を先に決めて固定する。**B: 存在するが CSS に直訳できない**（`line-height: AUTO`、`letter-spacing` の%指定、palt）は変換規則を1回決めて固定する。**C: 存在するが AI に届いていない**は、スクリプトで機械的に取得して解決する。

要点は、**読み取りと生成を混ぜないこと**。混ぜると読めなかった箇所を生成側の推測が静かに埋め、出力を見ても「読んだ値」と「創作した値」が区別できなくなる。取得スクリプトは欠損を `null` のまま残し、その一覧がそのまま「AI が創作する場所」のリストになる。AI の自己申告は使わない（埋めた自覚が無いため機能しない）。

検証にスクリーンショットのピクセル差分は使わない。Figma はテキストをブラウザに描かせておらず（自前レンダラ、ヒンティングなし）、アンチエイリアスのノイズが支配的で差分から原因への逆写像が無いため。代わりに `getComputedStyle` と `Range.getClientRects` の実測値を突き合わせる。

- `figma-impl-init/scripts/scan-file.js` — Figma ファイル全体の実測（palt の割合、フォント、余白スケール、Auto Layout の使用率）
- `figma-impl-init/templates/` — `conversion.md` / `defaults.md` / `reset.css` の草案
- `figma-impl/scripts/fetch-node.js` — ノードの値を正規化して取得。欠損は `null` のまま残す
- `figma-impl/scripts/verify.js` — Playwright で実測し、ズレた行だけを出力。`--pr` で全要素の実測値と見比べ用の画像を PR にコメントする（証跡）

### `ui-observation`

UI/UX について気づいたことを、あとで記事にまとめられる構造化された観察メモとして蓄積する。

「あの操作がイラッとした」程度の雑な入力で成立することを設計要件とし、評価軸を先に押し付けず、掘り下げの質問は一度に1つまでに制限する。1回の出力は記事ではなく観察メモで、溜まってから作品単位・軸単位で記事にまとめる。

- `references/axes.md` — 観察軸の定義。軸の一覧・定義・個数を持つ唯一の場所
- `templates/observation.md` — 観察メモ1件の形式
- `templates/article-draft.md` — 記事下書きの形式

観察メモ本体と作品名・アプリ名はこのリポジトリには置かず、公開しない別リポジトリで管理する。軸は製品に依存しない原則として書く。

### `retrospective` / `harness-improve`

作業の振り返りと、そこからの改善を、別々のタイミングで回す2スキル。

`retrospective` は作業の終わりに、訂正された点・手戻り・うまくいった点を1ファイルに記録する。記録するだけで、設定は変えない。`harness-improve` は記録が5件以上溜まったら新しいセッションで実行する。前回までの対策のあとに同じ失敗が再発していないかを確かめてから、繰り返した失敗と影響の大きい失敗だけを選んで、フック・CLAUDE.md・メモリ・スキルのどれで防ぐかを提案する。反映するのは承認されたものだけ。

記録と対策を分けるのは、1回きりの失敗まで対策すると、ルールが増えすぎて守られにくくなるため。

記録の保存先はこのリポジトリには置かず、作業者が決めた場所にする。スキルは保存先を推測せず、分からなければ聞く。

- `retrospective/templates/record.md` — 振り返り記録1件の形式
- `harness-improve/templates/improvements.md` — 処理済みの記録と、前回までの対策の確認結果、反映・見送った対策の記録の形式

### `handoff`

作業の途中で引き継ぎメモを残し、別のセッションで続きから再開する。

書くときは、git の実際の状態を調べてから、目標・決定事項・制約・進捗・次の手順を残す。決定事項と制約は要約せず、作業者の言葉のまま引用する。再開するときは、メモをそのまま信じず、ブランチやコミットの実際の状態と照合してから進む。

`retrospective` は失敗と学びの記録で、`handoff` は作業を続けるための記録。保存先は `retrospective` と同じく作業者が決め、分からなければ聞く。

- `handoff/templates/handoff.md` — 引き継ぎメモの形式

### `scenario-consistency-check`

ゲームのシナリオ・プロット・場面設計書の整合性を調べ、矛盾の候補を報告する。

資料から場面ごとの台帳（日時、場所、登場人物、入手・使用するもの、フラグ、明かす情報、伏線、分岐）を作り、観点ごとに突き合わせる。見つけたものは「矛盾」「疑い」「未確定」に分ける。「未定」「（仮）」の箇所は矛盾として扱わず、何が決まれば確かめられるかを書く。

報告だけを行い、原稿は直さない。叙述トリックなど意図的な食い違いの可能性があるため、直すかどうかは作業者が決める。

- `references/perspectives.md` — 観点の一覧（時系列、空間・移動、動機と行動、登場人物、情報を明かす順序、アイテム・手がかりの入手と使用、分岐・フラグ、プレイ順の自由度、世界観のルール、伏線、システムとの対応）

### `worktree-create` / `implement`

実装をワークツリーで進めるための2スキル。並行する PR どうしの衝突を避けるのが目的。

`implement` は実装の入口で、コードに触れる前に実装計画を出し、同じメッセージでワークツリーを作るかとブランチ名を聞く。作るかどうかはスキルが判定せず、毎回作業者が決める（CLAUDE.md の記述や依頼の種類は、おすすめの理由として添えるだけ）。作る場合は `worktree-create` を呼ぶ。計画には完了条件と禁止事項を書き、レビューで1件ずつ判定する。

`worktree-create` は `origin` を fetch して既定ブランチの最新から `.claude/worktrees/<名前>` に作り、lockfile に応じて依存を入れ、`EnterWorktree` で作業場所を移す。削除は行わず、作成時にワークツリーが5個以上か、マージ済み（スカッシュマージ後に push 先のブランチが消えたものを含む）があれば一覧で知らせる。

- `worktree-create/scripts/create.sh` — 作成・アラート・依存の導入

### `review-fix-pr`

`implement` の実装が終わったあとを引き継ぎ、レビュー、修正、検証、ドラフト PR の作成まで進める。`implement` の最後から呼ばれる。

レビューと修正は、別々のサブエージェントが担当する。`fixer` が直すたびに `reviewer` が確かめ、修正は最大3回で打ち切る。`reviewer` は、計画の完了条件と禁止事項を満たしたかも1件ずつ判定する。残った指摘は直さず、PR の本文に書く。

PR を作る前に、完了条件と禁止事項を1件ずつ実際に動かして確かめる（画面の変更は `break-check`）。結果は表にして PR の本文に載せ、マージするかの判断材料にする。

本文は `pr-description` で書く。マージは行わない。

対象リポジトリの `CLAUDE.md` / `AGENTS.md` に PR やコミットの決まりがあれば、そちらを優先する。

- `agents/reviewer.md` — 差分を読み、直すべき指摘と、完了条件・禁止事項の判定を返す。観点は通常のコードレビューと、[anthropics/claude-code-security-review](https://github.com/anthropics/claude-code-security-review) から取り込んだセキュリティ（[ライセンス](THIRD_PARTY_NOTICES.md)）
- `agents/fixer.md` — 指摘だけを直す

### `break-check`

フロントエンドの変更後に、アプリを実際に動かして壊しにいき、見た結果を報告する。テストや型チェックの通過だけで「完了」としないためのもの。

連打、途中での中断や画面遷移、同じ操作の繰り返し、空や極端に長い入力、コンソールエラーのうち、変更に関係する観点だけを選ぶ。報告には、実行したコマンド、見た結果、確認できなかった項目を必ず含める。起動方法はスキルに書かず、対象リポジトリから読み取る。

組み込みの `/verify` を置き換えないよう、別の名前にしてある。

## 設計方針

- **確認を手順に組み込む** — 生成物をそのまま確定せず、プレビューや推測箇所の明示を挟む
- **責務を分離する** — `pdf-booklet` では、Markdown 解釈とページネーション（共通ロジック）をデザイン（テンプレート）から切り離し、`HTML_CONTRACT.md` で両者の境界を定義している
- **出力量を先に決める** — `dev-setup` では厳格度と体制を縦軸にした決定表で導入対象を絞り、該当しないものは提案止まりにする
- **憶測で進めない** — 判断材料が足りない場合は質問する

## 動作環境

大半のスキルは Claude Code 単体で動く。外部依存があるものは以下。

### `pdf-booklet` / `pdf-booklet-template-designer`

```bash
pip install markdown beautifulsoup4 playwright
playwright install chromium

# プレビューと、表紙のノンブル除外に使用
brew install poppler   # pdftoppm / pdfunite / pdfinfo
```

poppler が無い環境では、表紙のノンブル除外が機能せず警告を出して全ページに入った状態で出力される。

### `dev-setup`

`jq`（設定の検出に使用）。導入するツール自体（Biome、lefthook 等）は、対象リポジトリ側にインストールする。

### `pr-description`

`gh`（既存 PR の本文とベースブランチの取得に使用）。`gh` が無い環境でも、ベースブランチを指定すれば `git` だけで差分の把握はできる。

### `comment-review`

`node`（層Aの lint の実行に使用。標準モジュールのみで動くので追加パッケージは不要）と `git`（検査対象の差分取得とシンボル照合に使用）。層BはAIの判断なので追加の依存は無い。

### `figma-impl-init` / `figma-impl`

Node.js 18 以降と、Figma の個人アクセストークン（環境変数 `FIGMA_TOKEN`）。検証スクリプトを使う場合は、検証対象のプロジェクト側に playwright が必要。

```bash
npm i -D playwright && npx playwright install chromium
```

検証結果を PR に投稿する（`verify.js --pr`）場合は、`gh` と、対象リポジトリへの push 権限が必要（画像を証跡専用ブランチ `figma-impl-evidence` に push するため）。

### `worktree-create`

`bash` と `git` 2.31 以降。依存の導入には、lockfile に対応するパッケージマネージャー（`npm` / `pnpm` / `yarn` / `bun`）。

### `review-fix-pr`

`git` と `gh`。対象リポジトリへの push と PR 作成の権限。

### `break-check`

ブラウザを操作できる手段（Playwright、Claude in Chrome など）と、対象リポジトリの起動に必要なもの。

## インストール

### プラグインとして入れる

Claude Code で次を実行する。全スキルとサブエージェントがまとめて入る。

```
/plugin marketplace add tttdddkkk/claude-skills
/plugin install tttdddkkk-skills@tttdddkkk
```

クラウドのセッションで使う場合は、[claude.ai のプラグイン設定](https://claude.ai/customize/plugins)でこのリポジトリをマーケットプレイスとして追加し、プラグインを有効にしてから、新しいセッションを始める。

下の手動コピーと併用すると、同じスキルが二重に入る。どちらか片方だけにする。

### 手動でコピーする

```bash
git clone https://github.com/tttdddkkk/claude-skills.git ~/.claude/skills
```

既に `~/.claude/skills` がある場合は、必要なスキルのディレクトリだけをコピーする。

ただし `figma-impl-init` と `figma-impl` は**対でコピーする**。前者のスクリプトが後者の共有モジュール（`figma-impl/scripts/figma-api.js`）を参照しているため、片方だけでは動かない。

`implement` も `worktree-create` と対でコピーする（ワークツリーを作るときに呼ぶため）。

`implement` から PR 作成まで進めるには、さらに `review-fix-pr`、`pr-description`、`break-check` をコピーし、サブエージェントを `~/.claude/agents/` に置く。`~/.claude/skills` に clone しただけでは、サブエージェントは読み込まれない。

```bash
mkdir -p ~/.claude/agents
cp ~/.claude/skills/agents/*.md ~/.claude/agents/
```

## 使い方

Claude Code で自然文で依頼すると、`description` のトリガーに応じて自動的に呼ばれる。

```
原稿をPDFにして
新しいテンプレートを作りたい
この手順をスキル化して
開発環境を整えたい
このコメント、実装と合ってるか見て
```

明示的に指定する場合は `/pdf-booklet` のようにスラッシュコマンドとして呼ぶ。プラグインとして入れた場合は `/tttdddkkk-skills:pdf-booklet` のように、プラグイン名を付ける。

## スキルの変更前後を比べる

PR に `skill-eval` ラベルを付けると、`evals/` の事例を変更前と変更後のスキルで3回ずつ動かし、結果を PR にコメントする。もう一度動かすときは、ラベルを外して付け直す。動かすたびに Claude のプランの使用量を消費する。

動かす前に、プランの残りの利用枠を確かめる。5時間の枠と週の枠のどちらかの残りが70%以下か、残りを確かめられなければ、動かさずにコメントで知らせる。それでも動かすときは、`skill-eval-force` ラベルを付ける。

動かすのは、変更したスキルの名前を `tags` に持つ事例だけ。変えた事例そのものと、スキルを変えたときは「ただの質問でスキルが発動しないか」の事例も動かす。

事例は [`claude plugin eval`](https://code.claude.com/docs/en/plugin-evals) の形式で、1件1ディレクトリ。足すときは、確かめたいスキルと、発動を取り合いそうなスキルの名前を `tags` に書く。サブエージェントは `agents-reviewer` のように書く。

## ライセンス

MIT
