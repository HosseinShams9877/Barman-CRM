/**
 * بازبینی زنده فاز ۱۰ — سایدبار/فیلتر کارها، فرم تب‌بندی‌شده پیش‌فاکتور،
 * تب حساب‌های غیرفعال، انواع حساب، قیمت خودکار خرید، جلوگیری از تکرار
 * ماده در BOM، نوار بررسی مدیر و پذیرش تولید.
 *
 * خروجی: .cache/verify/verify10.json
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const artifacts = resolve(root, ".cache/verify");
mkdirSync(artifacts, { recursive: true });
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const PORT = 3159;
const DB = `file:${resolve(root, ".cache/ui-parity/review.db").split("\\").join("/")}`;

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

const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--remote-debugging-port=9347", "--disable-gpu", "--no-first-run", "--no-sandbox",
  "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-extensions",
  `--user-data-dir=${resolve(artifacts, "chrome10")}`, `--disk-cache-dir=${resolve(artifacts, "chrome10-cache")}`,
  "about:blank",
], { stdio: "ignore" });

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

async function cdpSend(ws, method, params = {}) {
  const id = Math.floor(Math.random() * 1e9);
  ws.send(JSON.stringify({ id, method, params }));
  const start = Date.now();
  while (Date.now() - start < 15000) {
    const msg = await Promise.race([
      readOnce(ws),
      pause(15000 - (Date.now() - start)).then(() => null),
    ]);
    if (msg && msg.id === id) return msg.result;
  }
  throw new Error(`CDP timeout: ${method}`);
}

async function connectBrowser() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch("http://localhost:9347/json")).json();
      const tab = list.find((t) => t.type === "page");
      if (tab) {
        const ws = new WebSocket(tab.webSocketDebuggerUrl);
        await new Promise((done, fail) => {
          ws.addEventListener("open", done);
          ws.addEventListener("error", fail);
        });
        return ws;
      }
    } catch { /* */ }
    await pause(500);
  }
  throw new Error("Chrome debugger did not start");
}

const results = [];
const errors = [];
let currentUrl = "";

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

async function login(ws, role) {
  await navigate(ws, `http://localhost:${PORT}/login`);
  await evaluate(ws, `document.querySelector('#login-name').focus()`);
  await cdpSend(ws, "Input.insertText", { text: `ui-review-${role}` });
  await evaluate(ws, `document.querySelector('#login-password').focus()`);
  await cdpSend(ws, "Input.insertText", { text: "Review1405!" });
  await evaluate(ws, `document.querySelector('form.login-form').requestSubmit()`);
  await pause(4000);
}

try {
  const up = await waitServer();
  results.push({ step: "server-start", ok: up });

  const ws = await connectBrowser();
  await cdpSend(ws, "Log.enable");
  await cdpSend(ws, "Runtime.enable");
  await cdpSend(ws, "Network.enable");
  ws.addEventListener("message", (event) => {
    try {
      const msg = JSON.parse(String(event.data));
      if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error")
        errors.push(`LOG ${msg.params.entry.text}`);
      if (msg.method === "Runtime.exceptionThrown")
        errors.push(`EXC ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
      if (msg.method === "Network.loadingFailed") errors.push(`NET ${msg.params.errorText}`);
      if (msg.method === "Page.frameNavigated" && !msg.params.frame.parentId) currentUrl = msg.params.frame.url;
      if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400)
        errors.push(`HTTP ${msg.params.response.status} ${msg.params.response.url} page=${currentUrl}`);
    } catch { /* ignore */ }
  });

  // ۱) مدیریت — سایدبار کارهای من + نوار بررسی
  await login(ws, "management");
  results.push({
    step: "sidebar-tasks",
    tasks: await evaluate(ws, `[...document.querySelectorAll('a[href^="/orders?task="]')].map(a=>a.innerText.replace(/\\n/g,' ').trim())`),
  });

  await navigate(ws, `http://localhost:${PORT}/orders?task=approve`);
  results.push({
    step: "task-filter",
    chip: await evaluate(ws, `document.querySelector('.tag-chip')?.innerText.replace(/\\n/g,' ').trim() ?? null`),
    rows: await evaluate(ws, `document.querySelectorAll('tbody tr').length`),
  });

  // ۲) فرم تب‌بندی‌شده /orders/new
  await navigate(ws, `http://localhost:${PORT}/orders/new`);
  results.push({
    step: "new-order-tabs",
    dialog: await evaluate(ws, `document.querySelector('[role=dialog]')?.getAttribute('aria-label') ?? null`),
    tabs: await evaluate(ws, `[...document.querySelectorAll('[role=tab]')].map(t=>t.textContent.trim())`),
    priceReadOnly: await evaluate(ws, `(() => {
      const tab=[...document.querySelectorAll('[role=tab]')].find(t=>t.textContent.trim()==='اقلام');
      tab?.click();
      const sel=document.querySelector('select[id^="item-product-"]');
      if(!sel) return null;
      const opt=[...sel.options].find(o=>o.value);
      if(opt){ sel.value=opt.value; sel.dispatchEvent(new Event('change',{bubbles:true})); }
      return true;
    })()`),
  });
  await pause(400);
  results.push({
    step: "new-order-item",
    priceInput: await evaluate(ws, `(() => {
      const el=document.querySelector('input[id^="item-price-"]');
      return el ? { value: el.value, readOnly: el.readOnly } : null;
    })()`),
    qtyUnit: await evaluate(ws, `(() => {
      const q=document.querySelector('input[id^="item-qty-"]');
      return q ? { parent: q.parentElement.className, unit: q.parentElement.querySelector('small')?.textContent ?? null } : null;
    })()`),
    submitButtons: await evaluate(ws, `[...document.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(t=>t.includes('ارسال')||t.includes('پیش‌نویس'))`),
  });

  // ۳) مشتریان — تب غیرفعال‌ها
  await navigate(ws, `http://localhost:${PORT}/customers`);
  const tabs = await evaluate(ws, `[...document.querySelectorAll('[role=tab]')].map(t=>t.textContent.trim())`);
  await evaluate(ws, `[...document.querySelectorAll('[role=tab]')].find(t=>t.textContent.trim()==='غیرفعال‌ها')?.click()`);
  await pause(1500);
  results.push({
    step: "customers-tabs",
    tabs,
    inactiveEmptyOrRows: await evaluate(ws, `document.body.innerText.includes('حساب غیرفعالی وجود ندارد') ? 'empty' : document.querySelectorAll('tbody tr').length`),
  });

  // ۴) انواع حساب
  await navigate(ws, `http://localhost:${PORT}/admin/accounttypes`);
  results.push({
    step: "account-types",
    rows: await evaluate(ws, `document.querySelectorAll('tbody tr').length`),
    labels: await evaluate(ws, `[...document.querySelectorAll('tbody tr')].map(r=>r.querySelector('td')?.innerText.trim())`),
    hasAddForm: await evaluate(ws, `!!document.getElementById('at-label')`),
  });

  // ۵) خرید — قیمت خودکار
  await navigate(ws, `http://localhost:${PORT}/buys?new=1`);
  await evaluate(ws, `(() => {
    const sel=document.querySelector('select[id^="item-"]');
    if(!sel) return false;
    const opt=[...sel.options].find(o=>o.value);
    if(opt){ sel.value=opt.value; sel.dispatchEvent(new Event('change',{bubbles:true})); }
    return true;
  })()`);
  await pause(500);
  results.push({
    step: "buy-auto-price",
    price: await evaluate(ws, `(() => {
      const el=[...document.querySelectorAll('input')].find(i=>i.getAttribute('aria-label')==='قیمت خودکار از آخرین خرید');
      return el ? { value: el.value, readOnly: el.readOnly } : null;
    })()`),
    hint: await evaluate(ws, `document.body.innerText.includes('قیمت مواد اولیه دستی وارد نمی‌شود')`),
  });

  // ۶) BOM — جلوگیری از تکرار
  await navigate(ws, `http://localhost:${PORT}/admin/bom`);
  await evaluate(ws, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('افزودن ماده'))?.click()`);
  await pause(600);
  results.push({
    step: "bom-duplicate",
    check: await evaluate(ws, `(() => {
      const selects=[...document.querySelectorAll('select[aria-label="ماده اولیه"]')];
      if(selects.length<2) return { rows: selects.length };
      const first=selects[0].value;
      const opt=[...selects[1].options].find(o=>o.value===first);
      return { rows: selects.length, duplicateDisabled: opt ? opt.disabled : null, duplicateLabel: opt ? opt.textContent.trim() : null };
    })()`),
  });

  // ۷) نوار بررسی مدیریت روی پرونده مرحله ۲
  await navigate(ws, `http://localhost:${PORT}/orders/PF-UI02`);
  results.push({
    step: "management-review-bar",
    heading: await evaluate(ws, `[...document.querySelectorAll('h2')].map(h=>h.textContent.trim()).find(t=>t.includes('بررسی مدیر فروش')) ?? null`),
    buttons: await evaluate(ws, `[...document.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(t=>t.includes('تأیید')||t.includes('برگشت'))`),
    paymentSummary: await evaluate(ws, `document.body.innerText.includes('شرایط پرداخت')`),
  });

  // ۸) تولید — پذیرش سفارش مرحله ۶
  await cdpSend(ws, "Network.clearBrowserCookies");
  await login(ws, "production");
  await navigate(ws, `http://localhost:${PORT}/orders/PF-UI06`);
  results.push({
    step: "production-accept",
    heading: await evaluate(ws, `[...document.querySelectorAll('h2')].map(h=>h.textContent.trim()).find(t=>t.includes('پذیرش تولید')) ?? null`),
    denied: await evaluate(ws, `document.body.innerText.includes('مجوز تغییر مرحله')`),
  });

  // ۹) تومان و خطاهای کنسول
  await navigate(ws, `http://localhost:${PORT}/orders`);
  results.push({
    step: "toman",
    counts: await evaluate(ws, `({ toman: (document.body.innerText.match(/تومان/g)||[]).length, rial: (document.body.innerText.match(/ریال/g)||[]).length })`),
  });

  results.push({ step: "console-errors", errors });
  writeFileSync(resolve(artifacts, "verify10.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} catch (err) {
  results.push({ step: "fatal", error: String(err?.message ?? err) });
  writeFileSync(resolve(artifacts, "verify10.json"), JSON.stringify(results, null, 2));
  console.error(String(err?.message ?? err));
} finally {
  chrome.kill();
  server.kill();
  writeFileSync(resolve(artifacts, "server10.log"), serverLog.join(""));
  await pause(500);
  process.exit(0);
}
