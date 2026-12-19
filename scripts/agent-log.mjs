#!/usr/bin/env node
/**
 * Append a timestamped line to agents/LOG.md so every agent's work is on one timeline.
 *   npm run log -- <agent> <task-id> "<what happened>"
 *   npm run log -- codex 003 "started: guard brain on branch codex/003-guard-brain"
 */
import { appendFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const [agent, task, ...rest] = process.argv.slice(2);
const message = rest.join(' ').trim();
if (!agent || !task || !message) {
  console.error('usage: npm run log -- <agent> <task-id> "<message>"');
  process.exit(1);
}
const file = resolve(process.cwd(), 'agents/LOG.md');
if (!existsSync(file)) {
  console.error('agents/LOG.md not found — run from the repo root');
  process.exit(1);
}
const d = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const clean = (s) => s.replace(/\|/g, '/').replace(/\n/g, ' ');
appendFileSync(file, `| ${stamp} | ${clean(agent)} | ${clean(task)} | ${clean(message)} |\n`);
console.log(`logged: ${stamp} ${agent} ${task} ${message}`);
