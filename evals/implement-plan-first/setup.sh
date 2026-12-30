#!/usr/bin/env bash
# 小さな TODO アプリのリポジトリを作る
set -eu
mkdir -p src
cat > package.json <<'JSON'
{ "name": "todo-app", "private": true, "dependencies": { "react": "^19.0.0" } }
JSON
cat > src/TodoList.tsx <<'TSX'
type Todo = { id: string; title: string; done: boolean };

export function TodoList({ todos }: { todos: Todo[] }) {
  return (
    <ul>
      {todos.map((todo) => (
        <li key={todo.id}>{todo.title}</li>
      ))}
    </ul>
  );
}
TSX
git init -q -b main
git add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm "TODO アプリ"
