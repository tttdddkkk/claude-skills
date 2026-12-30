---
description: コードに触れる前に、完了条件と禁止事項のある計画を出す
tags: [implement, worktree-create, review-fix-pr, deep-investigation]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

TODOアプリに「完了したものを隠す」切り替えボタンを追加して。

リポジトリは React と TypeScript で、一覧は src/TodoList.tsx にあります。
props は todos: { id: string; title: string; done: boolean }[] だけで、todos.map で全件を li にして表示しています。状態管理のライブラリは使っていません。
