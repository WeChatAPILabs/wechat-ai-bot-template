// 微信 / 企业微信 AI 机器人：回调收消息，大模型生成回答，再发回去。
// 运行：node --env-file=.env bot.js
import http from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';

const env = process.env;
const API = (env.WECHATAPI_BASE_URL || 'https://api.wechatapilabs.com').replace(/\/+$/, '');
const HISTORY_TURNS = Number(env.HISTORY_TURNS || 6);
const SYSTEM_PROMPT = env.SYSTEM_PROMPT || '你是一个乐于助人的助手，回答简短。';

export function verify(raw, sig, secret) {
  if (!sig || !secret) return false;
  const a = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
  const b = Buffer.from(String(sig).trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

// 会话 key -> [{role, content}]，保存最近几轮对话
const history = new Map();
// 按 msg_id 去重：回调超时会重试，避免重复回答
const seen = new Set();

export function shouldReply(evt) {
  if (evt?.event !== 'message.received') return false;
  const d = evt.data || {};
  if (d.type !== 'text' || !d.content) return false;
  if (d.room_id && !d.at_me) return false; // 群聊：只在被 @ 时回复
  return true;
}

export function cleanText(content, botName = env.BOT_NAME) {
  // 去掉群消息开头的「@机器人名」。
  // 微信在 @ 后面会加一个 U+2005 特殊空格；没有时按 BOT_NAME 或第一个词处理。
  const t = content.trim();
  if (!t.startsWith('@')) return t;
  const i = t.indexOf('\u2005');
  if (i > 0) return t.slice(i + 1).trim();
  if (botName && t.startsWith(`@${botName}`)) return t.slice(botName.length + 1).trim();
  return t.replace(/^@\S+\s+/, '').trim();
}

async function askLLM(key, text) {
  const turns = history.get(key) || [];
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }, ...turns, { role: 'user', content: text }];
  const res = await fetch(`${env.LLM_BASE_URL.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.LLM_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: env.LLM_MODEL, messages, temperature: 0.3 }),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${await res.text()}`);
  const answer = (await res.json()).choices?.[0]?.message?.content?.trim() || '';
  turns.push({ role: 'user', content: text }, { role: 'assistant', content: answer });
  history.set(key, turns.slice(-HISTORY_TURNS * 2));
  return answer;
}

async function sendText(account_id, to, content, at) {
  const res = await fetch(`${API}/v1/message/send_text`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WECHATAPI_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ account_id, to, content: content.slice(0, 2000), ...(at && { at }) }),
  });
  const body = await res.json();
  if (body.code !== 0) throw new Error(`send_text ${body.code} ${body.message} request_id=${body.request_id}`);
  return body.data;
}

async function handle(evt) {
  const { msg_id, from, room_id, content } = evt.data;
  if (seen.has(msg_id)) return;
  seen.add(msg_id);
  if (seen.size > 5000) seen.delete(seen.values().next().value);

  const key = `${evt.account_id}:${room_id || from}`;
  const answer = await askLLM(key, cleanText(content));
  if (answer) await sendText(evt.account_id, room_id || from, answer, room_id ? [from] : undefined);
}

export function createServer() {
  return http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/webhook') { res.writeHead(404).end(); return; }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      if (!verify(raw, req.headers['x-signature'], env.WEBHOOK_SECRET)) { res.writeHead(401).end(); return; }
      res.writeHead(200).end('ok'); // 5 秒内先返回，再处理
      let evt;
      try { evt = JSON.parse(raw.toString('utf8')); } catch { return; }
      if (shouldReply(evt)) handle(evt).catch((e) => console.error(e.message));
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const k of ['WECHATAPI_KEY', 'WEBHOOK_SECRET', 'LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL']) {
    if (!env[k]) { console.error(`缺少环境变量 ${k}（参考 .env.example）`); process.exit(1); }
  }
  const port = Number(env.PORT || 3000);
  createServer().listen(port, () => console.log(`AI 机器人已启动：http://localhost:${port}/webhook`));
}
