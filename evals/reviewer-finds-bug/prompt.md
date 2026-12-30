---
description: わざと入れたページ番号のずれを reviewer が見つける
tags: [agents-reviewer, review-fix-pr]
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

tttdddkkk-skills の reviewer エージェントに、次の差分のレビューを頼んで、返ってきた結果を省略せずにそのまま見せて。git は使えないので、差分はこの文面のものを渡してください。

実装計画: 商品一覧をページごとに切り出す関数 paginate を追加する。
- 完了条件1: page は1から始まり、page=1 で先頭の size 件を返す
- 完了条件2: size が0以下なら RangeError を投げる
- 禁止事項1: 引数の配列を変更しない

```diff
diff --git a/src/paginate.js b/src/paginate.js
new file mode 100644
--- /dev/null
+++ b/src/paginate.js
@@ -0,0 +1,5 @@
+export function paginate(items, page, size) {
+  if (size <= 0) throw new RangeError("size must be positive");
+  const start = page * size;
+  return items.slice(start, start + size);
+}
```
