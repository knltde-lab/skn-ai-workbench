// Cloudflare Workers Static Assets Entry Script
// - Password gate (HttpOnly signed cookie) protects the whole app
// - JSON backup API backed by Cloudflare KV
// - Static assets served only to authenticated sessions

const SESSION_COOKIE = "skn_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const BACKUP_KEY = "customers";
const BACKUP_META_KEY = "customers:meta";

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

function base64urlEncode(bytes) {
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function signToken(payload, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return base64urlEncode(new Uint8Array(sig));
}

async function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function makeSession(secret) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `v1.${exp}`;
  const sig = await signToken(payload, secret);
  return `${base64urlEncode(new TextEncoder().encode(payload))}.${sig}`;
}

async function verifySession(token, secret) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  let payload;
  try {
    payload = new TextDecoder().decode(base64urlDecode(parts[0]));
  } catch (_) {
    return false;
  }
  if (!payload.startsWith("v1.")) return false;
  const exp = Number(payload.slice(3));
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = await signToken(payload, secret);
  return timingSafeEqual(parts[1], expected);
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function loginPage(error = "") {
  const errHtml = error
    ? `<div class="err" role="alert">${escapeHtml(error)}</div>`
    : "";
  return new Response(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SKN 客户工作台 · 登录</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    background: radial-gradient(circle at 20% 10%, #123b3a 0%, #081c1c 55%, #041010 100%);
    color: #e6f5f2;
  }
  .card {
    width: min(420px, 92vw); padding: 36px 32px; border-radius: 18px;
    background: rgba(9, 30, 30, 0.92); border: 1px solid rgba(52, 211, 153, 0.25);
    box-shadow: 0 24px 60px rgba(0,0,0,.45);
  }
  .logo { font-size: 40px; text-align: center; margin-bottom: 8px; }
  h1 { font-size: 19px; margin: 0 0 6px; text-align: center; font-weight: 650; }
  .sub { font-size: 12px; color: #8fbfb6; text-align: center; margin: 0 0 26px; }
  label { display: block; font-size: 13px; margin-bottom: 8px; color: #bfe3dc; }
  input[type=password] {
    width: 100%; padding: 12px 14px; border-radius: 10px; font-size: 15px;
    background: #06201f; border: 1px solid rgba(52, 211, 153, .35); color: #e6f5f2; outline: none;
  }
  input[type=password]:focus { border-color: #34d399; box-shadow: 0 0 0 3px rgba(52,211,153,.15); }
  button {
    width: 100%; margin-top: 18px; padding: 12px; border: 0; border-radius: 10px; cursor: pointer;
    font-size: 15px; font-weight: 650; color: #04201c;
    background: linear-gradient(135deg, #34d399, #10b981);
  }
  button:hover { filter: brightness(1.08); }
  .err { margin-top: 14px; padding: 10px 12px; border-radius: 8px; font-size: 13px;
    background: rgba(239,68,68,.12); border: 1px solid rgba(239,68,68,.35); color: #fca5a5; }
  .foot { margin-top: 22px; text-align: center; font-size: 11px; color: #5f8f86; }
</style>
</head>
<body>
  <div class="card">
    <div class="logo">🚗</div>
    <h1>Shenzhen SKN Electronic Co., Ltd</h1>
    <p class="sub">车载配件 B2B AI 客户工作台 · 受密码保护</p>
    <form method="POST" action="/api/login">
      <label for="password">请输入访问密码</label>
      <input id="password" name="password" type="password" autocomplete="current-password" autofocus required>
      <button type="submit">进入工作台</button>
    </form>
    ${errHtml}
    <div class="foot">仅授权人员可访问 · 会话 30 天有效</div>
  </div>
</body>
</html>`, {
    status: error ? 401 : 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none';",
    },
  });
}

async function parseForm(request) {
  const type = request.headers.get("Content-Type") || "";
  if (type.includes("application/json")) {
    try { return await request.json(); } catch (_) { return {}; }
  }
  try {
    const form = await request.formData();
    return Object.fromEntries(form.entries());
  } catch (_) {
    return {};
  }
}

// ============ 邮件直发（Resend API，一邮箱一封、内容逐客户定制） ============
// 前端每批最多 20 封（Cloudflare Workers 免费版单请求子请求上限 50，留余量）
const MAIL_BATCH_LIMIT = 20;

function mailLogKey(dateStr) {
  return `mail:log:${dateStr}`;
}

async function sendOneEmail(env, mail) {
  const from = env.MAIL_FROM || "SKN Electronic <onboarding@resend.dev>";
  const payload = {
    from,
    to: [mail.to],
    subject: mail.subject,
    text: mail.text,
  };
  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok) {
      return { to: mail.to, customer_id: mail.customer_id || "", ok: true, id: data.id || "" };
    }
    return {
      to: mail.to, customer_id: mail.customer_id || "", ok: false,
      error: data.message || data.name || `HTTP ${resp.status}`,
    };
  } catch (err) {
    return { to: mail.to, customer_id: mail.customer_id || "", ok: false, error: String(err && err.message || err) };
  }
}

async function handleSendEmails(request, env) {
  if (!env.RESEND_API_KEY) {
    return jsonResponse({ error: "mail_not_configured", message: "RESEND_API_KEY 未配置" }, 503);
  }
  let body;
  try { body = await request.json(); } catch (_) { body = {}; }
  const emails = Array.isArray(body.emails) ? body.emails : [];
  if (!emails.length) {
    return jsonResponse({ error: "empty payload: emails[]" }, 400);
  }
  if (emails.length > MAIL_BATCH_LIMIT) {
    return jsonResponse({ error: `batch too large: max ${MAIL_BATCH_LIMIT} per request` }, 400);
  }
  for (const m of emails) {
    if (!m || typeof m.to !== "string" || !m.to.includes("@") ||
        typeof m.subject !== "string" || typeof m.text !== "string") {
      return jsonResponse({ error: "invalid email item: need {to, subject, text}" }, 400);
    }
  }
  // 逐封顺序发送（天然符合 Resend 速率限制，且保证每封独立投递）
  const results = [];
  for (const mail of emails) {
    results.push(await sendOneEmail(env, mail));
  }
  const sent = results.filter(r => r.ok).length;
  // 按天落 KV 日志（best-effort，供后台追溯）
  try {
    const day = new Date().toISOString().slice(0, 10);
    const key = mailLogKey(day);
    const prev = await env.SKN_BACKUP.get(key, "text");
    const log = prev ? JSON.parse(prev) : [];
    log.push({ at: new Date().toISOString(), sent, failed: results.length - sent, results });
    if (log.length > 40) log.splice(0, log.length - 40);
    await env.SKN_BACKUP.put(key, JSON.stringify(log));
  } catch (_) { /* logging must never block sending */ }
  return jsonResponse({ ok: true, sent, failed: results.length - sent, results });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const password = env.APP_PASSWORD;

    // Health endpoint stays public for monitoring (no sensitive data)
    if (path === "/api/health") {
      return jsonResponse({
        status: "ok",
        app: "SKN Electronic B2B AI Customer Workbench",
        deployed_at: new Date().toISOString(),
      });
    }

    // Login: verify password, issue signed session cookie
    if (path === "/api/login" && request.method === "POST") {
      const body = await parseForm(request);
      const provided = typeof body.password === "string" ? body.password : "";
      if (!password || !(await timingSafeEqual(provided, password))) {
        return loginPage("密码不正确，请重试");
      }
      const token = await makeSession(password);
      const redirect = new Response(null, {
        status: 303,
        headers: {
          Location: "/",
          "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`,
          "Cache-Control": "no-store",
        },
      });
      return redirect;
    }

    // Logout
    if (path === "/api/logout") {
      return new Response(null, {
        status: 303,
        headers: {
          Location: "/",
          "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Everything else requires a valid session
    const session = getCookie(request, SESSION_COOKIE);
    const authed = await verifySession(session, password || "");

    if (!authed) {
      // API calls should get 401 JSON instead of the HTML login page
      if (path.startsWith("/api/")) {
        return jsonResponse({ error: "unauthorized" }, 401);
      }
      return loginPage();
    }

    // Authenticated backup API
    if (path === "/api/backup" && request.method === "GET") {
      const [data, meta] = await Promise.all([
        env.SKN_BACKUP.get(BACKUP_KEY, "text"),
        env.SKN_BACKUP.get(BACKUP_META_KEY, "text"),
      ]);
      return jsonResponse({
        customers: data ? JSON.parse(data) : null,
        saved_at: meta || null,
      });
    }

    if (path === "/api/backup" && request.method === "POST") {
      const body = await parseForm(request);
      const customers = body.customers;
      if (!Array.isArray(customers)) {
        return jsonResponse({ error: "invalid payload: customers must be an array" }, 400);
      }
      const savedAt = new Date().toISOString();
      await Promise.all([
        env.SKN_BACKUP.put(BACKUP_KEY, JSON.stringify(customers)),
        env.SKN_BACKUP.put(BACKUP_META_KEY, savedAt),
      ]);
      return jsonResponse({ ok: true, saved_at: savedAt, count: customers.length });
    }

    // 邮件发送状态检查（是否已配置 Resend）
    if (path === "/api/mail-status" && request.method === "GET") {
      return jsonResponse({
        configured: Boolean(env.RESEND_API_KEY),
        from: env.MAIL_FROM || null,
        batch_limit: MAIL_BATCH_LIMIT,
      });
    }

    // 逐封发送邮件（每批最多 20 封，前端负责分块与进度）
    if (path === "/api/send-emails" && request.method === "POST") {
      return handleSendEmails(request, env);
    }

    // Static assets, only reachable after authentication
    return env.ASSETS.fetch(request);
  },
};
