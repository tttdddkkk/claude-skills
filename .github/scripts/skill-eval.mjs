#!/usr/bin/env node
// スキルの変更前後の評価（.github/workflows/skill-eval.yml）で使う。
//
//   skill-eval.mjs select <変更ファイルの一覧>
//     動かす事例の名前を1行ずつ出す。
//   skill-eval.mjs report <変更前.json> <変更後.json> <変更ファイルの一覧>
//     2回分の結果を Markdown の表にする。比べられない結果が混ざっていれば終了コード1。
//   skill-eval.mjs limits <claude -p の stream-json 出力> <しきい値(%)>
//     プランの残りの利用枠がしきい値以下か、確かめられなければ、知らせる文を出して終了コード3。
//     公開リポジトリのコメントに載るため、残量の数字そのものは出さない。
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// 比較の仕組みだけを変えたときは、動くことを確かめる最小限の事例（always）だけにする
const MECHANISM = /^\.github\/(workflows\/skill-eval\.yml|scripts\/skill-eval\.mjs)$/;

/** 変更されたファイルから、動かす事例と、変更されたのに事例が無いスキルを決める。 */
function select(listPath) {
  const files = readFileSync(listPath, 'utf8').split('\n').filter(Boolean);
  const changedTags = new Set();
  const changedCases = new Set();
  let always = false;
  for (const f of files) {
    const [dir, second] = f.split('/');
    if (MECHANISM.test(f)) always = true;
    else if (dir === 'evals') changedCases.add(second);
    else if (dir === 'agents' && second?.endsWith('.md')) changedTags.add(`agents-${second.slice(0, -3)}`);
    // SKILL.md の無いディレクトリとルート直下のファイルは、スキルの動作に関係しない
    else if (second && existsSync(`${dir}/SKILL.md`)) changedTags.add(dir);
  }
  if (changedTags.size > 0) always = true;

  const cases = [];
  const covered = new Set();
  for (const name of readdirSync('evals').sort()) {
    const file = `evals/${name}/prompt.md`;
    if (!existsSync(file)) continue;
    const m = readFileSync(file, 'utf8').match(/^tags: \[(.*)\]$/m);
    const tags = (m?.[1] ?? '').split(',').map((t) => t.trim());
    for (const t of tags) covered.add(t);
    if (changedCases.has(name) || (always && tags.includes('always')) || tags.some((t) => changedTags.has(t))) cases.push(name);
  }
  return { cases, untested: [...changedTags].filter((t) => !covered.has(t)) };
}

function load(path) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return { problem: `結果を読めません（${e.message}）`, cases: new Map() };
  }
  const problem = doc.partial ? `途中で止まりました（${doc.partialReason}）` : null;
  return { problem, cost: doc.costUsd, version: doc.claudeVersion, cases: new Map((doc.cases ?? []).map((c) => [c.name, c])) };
}

/** 事例ごとに、判定できた回数と、判定項目ごとの合格数を数える。 */
function count(c) {
  const all = c?.arms?.with ?? [];
  // ターン数の上限で止まった回も、そこまでの内容で判定されている
  const runs = all.map((r) => (/maximum number of turns/.test(r.error ?? '') ? { ...r, error: null } : r));
  const graded = runs.filter((r) => (r.graders ?? []).length > 0);
  const passed = new Map();
  for (const r of graded) for (const g of r.graders) passed.set(g.name, (passed.get(g.name) ?? 0) + (g.passed ? 1 : 0));
  const errors = [...new Set(runs.map((r) => r.error).filter(Boolean))];
  return { total: runs.length, graded: graded.length, passed, errors };
}

/** 不合格の理由を読めるよう、その回で使ったツールと最後の返答を取り出す。記録が残っていなければ null。 */
function trace(run) {
  let lines;
  try {
    lines = readFileSync(run.tracePath, 'utf8').split('\n');
  } catch {
    return null;
  }
  const tools = [];
  let reply = '';
  for (const line of lines) {
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    if (m.type !== 'assistant' || m.parent_tool_use_id) continue;
    for (const block of m.message?.content ?? []) {
      if (block.type === 'tool_use') tools.push(block.name === 'Skill' ? `Skill(${block.input?.skill})` : block.name);
      if (block.type === 'text' && block.text.trim()) reply = block.text;
    }
  }
  return { tools, reply };
}

const cell = (s) => String(s).replace(/\s+/g, ' ').replace(/\|/g, '\\|').replace(/[<>`@]/g, '').slice(0, 300);

function report(beforePath, afterPath, listPath) {
  const before = load(beforePath);
  const after = load(afterPath);
  const out = ['## スキルの変更前後の比較', ''];
  const rows = [];
  const notes = [];
  let down = 0;
  let up = 0;
  let unusable = 0;
  let zero = 0;
  const details = [];
  for (const t of select(listPath).untested) notes.push(`${cell(t)} を確かめる事例がありません。evals/ に足すまで、このスキルの変化は分かりません`);
  for (const [label, r] of [['変更前', before], ['変更後', after]]) if (r.problem) notes.push(`${label}: ${r.problem}`);

  for (const name of new Set([...before.cases.keys(), ...after.cases.keys()])) {
    const b = count(before.cases.get(name));
    const a = count(after.cases.get(name));
    for (const [label, r] of [['変更前', b], ['変更後', a]]) {
      if (r.graded < r.total) notes.push(`${name}（${label}）: ${r.total}回のうち${r.total - r.graded}回は判定できませんでした`);
      for (const e of r.errors) notes.push(`${name}（${label}）のエラー: ${cell(e)}`);
    }
    if (b.graded === 0 || a.graded === 0 || b.graded < b.total || a.graded < a.total) unusable += 1;
    const miss = (after.cases.get(name)?.arms?.with ?? []).find((r) => (r.graders ?? []).some((g) => !g.passed));
    const t = miss && trace(miss);
    if (t) {
      const names = miss.graders.filter((g) => !g.passed).map((g) => g.name).join('、');
      details.push(`- **${cell(name)}**（不合格: ${cell(names)}）`, `  - 使ったツール: ${cell(t.tools.join(' → ')) || 'なし'}`, `  - 最後の返答: ${cell(t.reply) || 'なし'}`);
    }
    for (const g of new Set([...b.passed.keys(), ...a.passed.keys()])) {
      const pb = b.graded ? (b.passed.get(g) ?? 0) / b.graded : null;
      const pa = a.graded ? (a.passed.get(g) ?? 0) / a.graded : null;
      let mark = '';
      if (pb === null || pa === null) mark = '比べられない';
      // 同じスキルどうしを比べても1回分は変わることがあるため、1回分の差は数えない
      else if (Math.abs(pa - pb) * Math.min(a.graded, b.graded) > 1.001) {
        if (pa < pb) { mark = '🔻 下がった'; down += 1; } else { mark = '🔺 上がった'; up += 1; }
      } else if (pa !== pb) mark = '1回分の差';
      else if (pa === 0) { mark = '⚠️ どちらも0回'; zero += 1; }
      const show = (r, p) => (p === null ? '—' : `${r.passed.get(g) ?? 0}/${r.graded}`);
      rows.push(`| ${cell(name)} | ${cell(g)} | ${show(b, pb)} | ${show(a, pa)} | ${mark} |`);
    }
  }

  if (zero > 0) notes.push(`どちらも0回の項目が${zero}件あります。スキルが悪くなっても、この項目では分かりません`);

  const failed = Boolean(before.problem || after.problem || unusable > 0 || rows.length === 0);
  if (rows.length === 0) out.push('⚠️ **比べられません** — 判定できた事例がありません。');
  else {
    if (failed) out.push('⚠️ **一部を比べられません** — 下の注意を確認してください。', '');
    out.push(`下がった項目: ${down}件、上がった項目: ${up}件`, '');
    out.push('| 事例 | 判定項目 | 変更前 | 変更後 | |', '| --- | --- | --- | --- | --- |', ...rows);
    out.push('', '数字は「合格した回数/判定した回数」です。同じスキルでも1回分は変わることがあるため、2回分以上の差だけを「下がった」「上がった」に数えます。');
  }
  if (notes.length > 0) out.push('', '**注意**', '', ...notes.map((n) => `- ${n}`));
  if (details.length > 0) out.push('', '<details><summary>変更後で不合格だった回の例</summary>', '', ...details, '', '</details>');
  const cost = (before.cost ?? 0) + (after.cost ?? 0);
  out.push('', `Claude Code ${cell(after.version ?? before.version ?? '不明')}、使用量の目安 $${cost.toFixed(2)}（定価換算）`);
  return { text: out.join('\n'), failed };
}

const WINDOWS = { five_hour: '5時間の枠', '5h': '5時間の枠', seven_day: '週の枠', '7d': '週の枠' };

function limits(path, thresholdText) {
  const threshold = Number(thresholdText);
  const remaining = new Map();
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    if (m.type !== 'rate_limit_event') continue;
    const info = m.rate_limit_info ?? {};
    // 形が変わったときに調べられるよう、数字を伏せて実行ログに残す（1未満かどうかだけは分かる）
    console.error(JSON.stringify(info).replace(/\b0\.|\d/g, (d) => (d === '0.' ? d : '#')));
    // utilization は使った割合（0〜1）。1回の返答で両方の枠が届くことを、2026-12-30 に GitHub の実行ログで確かめた。
    // unifiedWindows は公式の型定義に無いため、無くなれば「確かめられない」になる
    const add = (key, used) => {
      if (WINDOWS[key] && typeof used === 'number') remaining.set(WINDOWS[key], Math.max(0, 1 - used) * 100);
    };
    add(info.rateLimitType, info.utilization);
    for (const [key, w] of Object.entries(info.unifiedWindows ?? {})) add(key, w?.utilization);
  }
  const low = [...remaining].filter(([, left]) => left <= threshold).map(([name]) => name);
  const unknown = [...new Set(Object.values(WINDOWS))].filter((name) => !remaining.has(name));
  if (low.length === 0 && unknown.length === 0) return null;
  const reasons = [];
  if (low.length > 0) reasons.push(`${low.join('と')}の残りが${threshold}%以下です。`);
  if (unknown.length > 0) reasons.push(`${unknown.join('と')}の残りを確かめられませんでした。`);
  return ['## スキルの変更前後の比較', '', `⏸️ **まだ動かしていません** — ${reasons.join('')}`, '', 'このまま動かすときは、`skill-eval-force` ラベルを付けてください。'].join('\n');
}

const [command, ...args] = process.argv.slice(2);
if (command === 'select' && args.length === 1) {
  console.log(select(args[0]).cases.join('\n'));
} else if (command === 'report' && args.length === 3) {
  const { text, failed } = report(...args);
  console.log(text);
  process.exitCode = failed ? 1 : 0;
} else if (command === 'limits' && args.length === 2) {
  const alert = limits(args[0], args[1]);
  if (alert) {
    console.log(alert);
    process.exitCode = 3;
  }
} else {
  console.error('使い方: skill-eval.mjs select <変更ファイルの一覧> | report <変更前.json> <変更後.json> <変更ファイルの一覧> | limits <stream-json> <しきい値>');
  process.exitCode = 2;
}
