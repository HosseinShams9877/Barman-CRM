/**
 * بازبینی زنده فاز ۹ — ورود نقش‌ها، گروه «کارهای من» سایدبار، فیلتر
 * /orders?task=، ستون‌های جدید مشتریان، فرم خرید آژانسی، رزرو در انبار
 * و مقادیر تومان. خروجی: .cache/verify/verify.json و لاگ کامل.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const artifacts = resolve(root, ".cache/verify");
mkdirSync(artifacts, { recursive: true });
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const PORT = 3159;
const DB = `file:${resolve(root, ".cache/ui-parity/review.db").replaceAll("\\", "/")}`;

// --- راه‌اندازی سرور production build ---
const server = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["next", "start", "-p", String(PORT)], {
  cwd: root,
  shell: process.platform === "win32",
  env: { ...process.env, DATABASE_URL: DB, NODE_ENV: "production" },
  stdio: ["ignore", "pipe", "pipe"],
});
const serverLog = [];
server.stdout.on("data", (d) => serverLog.push(d.toString()));
server.stderr.on("data", (d) => serverLog.push(d.toString()));

async function waitServer() {
  for (let i = 0; i < 90; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/api/health`);
      if (res.ok) return true;
    } catch { /* در حال بالا آمدن */ }
    await pause(1000);
  }
  return false;
}

// --- Chrome headless با CDP ---
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--remote-debugging-port=9346", "--disable-gpu", "--no-first-run", "--no-sandbox",
  "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-extensions",
  `--user-data-dir=${resolve(artifacts, "chrome")}`, `--disk-cache-dir=${resolve(artifacts, "chrome-cache")}`,
  "about:blank",
], { stdio: "ignore" });

async function cdpSend(ws, method, params = {}) {
  const id = Math.floor(Math.random() * 1e9);
  ws.send(JSON.stringify({ id, method, params }));
  const start = Date.now();
  while (Date.now() - start < 30000) {
    const msg = await readOnce(ws);
    if (msg.id === id) return msg.result;
  }
  throw new Error(`CDP timeout: ${method}`);
}

function readOnce(ws) {
  return new Promise((done) => {
    const handler = (event) => {
      const msg = JSON.parse(String(event.data));
      ws.removeEventListener("message", handler);
      done(msg);
    };
    ws.addEventListener("message", handler);
  });
}

async function connectBrowser() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch("http://localhost:9346/json")).json();
      const tab = list.find((t) => t.type === "page");
      if (tab) {
        const ws = new WebSocket(tab.webSocketDebuggerUrl);
        await new Promise((done, fail) => { ws.addEventListener("open", done); ws.addEventListener("error", fail); });
        return { ws, tab };
      }
    } catch { /* در حال بالا آمدن */ }
    await pause(500);
  }
  throw new Error("Chrome debugger did not start");
}

const results = [];
const errors = [];

async function navigate(ws, url) {
  await cdpSend(ws, "Page.enable");
  await cdpSend(ws, "Runtime.enable");
  await cdpSend(ws, "Page.navigate", { url });
  await pause(2500);
}

async function evaluate(ws, expr) {
  const r = await cdpSend(ws, "Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) return { error: r.exceptionDetails.exception?.description ?? "eval error" };
  return r.result.value;
}

async function consoleErrors(ws) {
  // جمع‌آوری خطاهای کنسول از طریق Log/Runtime — بافر رویدادها
  return errors.slice();
}

async function login(ws, role) {
  await navigate(ws, `http://localhost:${PORT}/login`);
  await evaluate(ws, `document.querySelector('#login-name').focus()`);
  await cdpSend(ws, "Input.insertText", { text: `ui-review-${role}` });
  await evaluate(ws, `document.querySelector('#login-password').focus()`);
  await cdpSend(ws, "Input.insertText", { text: "Review1405!" });
  await evaluate(ws, `document.querySelector('form.login-form').requestSubmit()`);
  await pause(4000);
}

// اجرا
try {
  const up = await waitServer();
  results.push({ step: "server-start", ok: up, log: serverLog.slice(-5).join("") });

  const { ws } = await connectBrowser();
  await cdpSend(ws, "Log.enable");
  await cdpSend(ws, "Runtime.enable");
  ws.addEventListener("message", (event) => {
    const data = event.data;
    try {
      const msg = JSON.parse(data.toString());
      if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") errors.push(`LOG ${msg.params.entry.text}`);
      if (msg.method === "Runtime.exceptionThrown") errors.push(`EXC ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
      if (msg.method === "Network.loadingFailed") errors.push(`NET ${msg.params.url} ${msg.params.errorText}`);
    } catch { /* ignore */ }
  });

  // ۱) ورود مدیریت — سایدبار با گروه کارهای من + نشان‌ها
  await login(ws, "management");
  const home = await evaluate(ws, `document.body.innerText.slice(0, 400)`);
  const sidebarTasks = await evaluate(ws, `
    (() => {
      const links = [...document.querySelectorAll('a[href^="/orders?task="]')];
      return links.map(a => ({ href: a.getAttribute('href'), text: a.innerText.replace(/\\n/g, ' ').trim() }));
    })()
  `);
  results.push({ step: "management-sidebar-tasks", tasks: sidebarTasks, errors: await consoleErrors(ws) });

  // ۲) فیلتر ?task=approve
  await navigate(ws, `http://localhost:${PORT}/orders?task=approve`);
  const taskFilter = await evaluate(ws, `
    (() => {
      const chip = document.querySelector('.tag-chip');
      const rows = [...document.querySelectorAll('tbody tr')].length;
      return { chip: chip ? chip.innerText.replace(/\\n/g,' ').trim() : null, rows };
    })()
  `);
  results.push({ step: "orders-task-filter", taskFilter, errors: await consoleErrors(ws) });

  // ۳) سایدبار production — ورود نقش تولید
  await cdpSend(ws, "Network.clearBrowserCookies");
  await login(ws, "production");
  const prodSidebar = await evaluate(ws, `
    (() => {
      const links = [...document.querySelectorAll('a[href^="/orders?task="]')];
      return links.map(a => a.innerText.replace(/\\n/g, ' ').trim());
    })()
  `);
  results.push({ step: "production-sidebar-tasks", tasks: prodSidebar, errors: await consoleErrors(ws) });

  // ۴) customers — ستون‌های جدید
  await cdpSend(ws, "Network.clearBrowserCookies");
  await login(ws, "management");
  await navigate(ws, `http://localhost:${PORT}/customers`);
  const customers = await evaluate(ws, `
    (() => {
      const heads = [...document.querySelectorAll('th')].map(t => t.innerText.trim());
      const firstRow = document.querySelector('tbody tr');
      const cells = firstRow ? [...firstRow.querySelectorAll('td')].map(t => t.innerText.trim().slice(0, 40)) : [];
      return { heads, cells };
    })()
  `);
  results.push({ step: "customers-columns", customers, errors: await consoleErrors(ws) });

  // ۵) buys — رادیو نوع خرید در فرم
  await navigate(ws, `http://localhost:${PORT}/buys?new=1`);
  const buyForm = await evaluate(ws, `
    (() => {
      const radios = [...document.querySelectorAll('input[name=buy-kind]')];
      return radios.map(r => ({ value: r.value, checked: r.checked }));
    })()
  `);
  results.push({ step: "buys-kind-radios", buyForm, errors: await consoleErrors(ws) });

  // ۶) stock — ستون رزرو
  await navigate(ws, `http://localhost:${PORT}/stock`);
  const stockHeads = await evaluate(ws, `[...document.querySelectorAll('th')].map(t => t.innerText.trim())`);
  results.push({ step: "stock-columns", heads: stockHeads, errors: await consoleErrors(ws) });

  // ۷) amount در تومان — یک صفحه سفارش
  await navigate(ws, `http://localhost:${PORT}/orders`);
  const tomanText = await evaluate(ws, `
    (() => {
      const txt = document.body.innerText;
      const toman = (txt.match(/تومان/g) || []).length;
      const rial = (txt.match(/ریال/g) || []).length;
      return { toman, rial };
    })()
  `);
  results.push({ step: "toman-display", tomanText, errors: await consoleErrors(ws) });

  // ۸) admin panels — تعاریف بدون خطا
  for (const path of ["/admin/products", "/admin/customers", "/admin/users"]) {
    await navigate(ws, `http://localhost:${PORT}${path}`);
    const ok = await evaluate(ws, `document.querySelectorAll('tbody tr').length`);
    results.push({ step: `admin-${path}`, rows: ok, errors: await consoleErrors(ws) });
  }

  writeFileSync(resolve(artifacts, "verify.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} catch (err) {
  results.push({ step: "fatal", error: String(err?.message ?? err) });
  writeFileSync(resolve(artifacts, "verify.json"), JSON.stringify(results, null, 2));
  console.error(String(err?.message ?? err));
} finally {
  chrome.kill();
  server.kill();
  writeFileSync(resolve(artifacts, "server.log"), serverLog.join(""));
  await pause(1000);
}
