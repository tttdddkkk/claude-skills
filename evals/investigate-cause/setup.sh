#!/usr/bin/env bash
# ログインがたまに失敗する、小さなサーバーのリポジトリを作る
set -eu
mkdir -p src
cat > package.json <<'JSON'
{ "name": "login-app", "private": true, "type": "module", "dependencies": { "express": "^5.0.0" } }
JSON
cat > src/session.js <<'JS'
const sessions = new Map();
const TTL_MS = 5 * 60 * 1000;

export async function createSession(store, userId) {
  const id = Math.floor(Math.random() * 10000).toString();
  sessions.set(id, { userId, expires: Date.now() + TTL_MS });
  store.save(id, userId);
  return id;
}

export async function findSession(store, id) {
  const cached = sessions.get(id);
  if (cached && cached.expires > Date.now()) return cached;
  return store.load(id);
}
JS
cat > src/login.js <<'JS'
import { createSession, findSession } from './session.js';

export async function login(req, res, { store, users }) {
  const user = await users.verify(req.body.email, req.body.password);
  if (!user) return res.status(401).json({ error: 'invalid' });
  const id = await createSession(store, user.id);
  res.cookie('sid', id).redirect('/home');
}

export async function requireLogin(req, res, next, { store }) {
  const session = await findSession(store, req.cookies.sid);
  if (!session) return res.redirect('/login?error=failed');
  req.userId = session.userId;
  next();
}
JS
git init -q -b main
git add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm "ログイン機能"
