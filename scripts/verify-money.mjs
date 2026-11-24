/**
 * بازبینی زنده تومان/کاما — نمایش و ورودی (CD-66).
 * خروجی: .cache/verify/verify-money.json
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

const server = spawn("npx.cmd", ["next", "start", "-p", String(PORT)], {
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
    } catch { /* */ }
    await pause(1000);
  }
  return false;
}

const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--remote-debugging-port=9348", "--disable-gpu", "--no-first-run", "--no-sandbox",
  "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-extensions",
  `--user-data-dir=${resolve(artifacts, "chrome-money")}`, `--disk-cache-dir=${resolve(artifacts, "chrome-money-cache")}`,
  "about:blank",
], { stdio: "ignore" });

function readOnce(ws) {
  return new Promise((done) => {
    const handler = (event) => {
      ws.removeEventListener("message", handler);
      done(JSON.parse(String(event.data)));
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
      pause(Math.max(1, 15000 - (Date.now() - start))).then(() => null),
    ]);
    if (msg && msg.id === id) return msg.result;
  }
  throw new Error(`CDP timeout: ${method}`);
}

async function connectBrowser() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch("http://localhost:9348/json")).json();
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

const rialCount = (ws) => evaluate(ws, `(document.body.innerText.match(/ریال/g)||[]).length`);
const commaSample = (ws) =>
  evaluate(ws, `(document.body.innerText.match(/\\d{1,3}(?:,\\d{3})+/g)||[]).slice(0,8)`);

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
      if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400)
        errors.push(`HTTP ${msg.params.response.status} ${msg.params.response.url}`);
    } catch { /* */ }
  });

  await login(ws, "management");

  // ۱) کاتالوگ محصولات — نمایش و ورودی زنده
  await navigate(ws, `http://localhost:${PORT}/admin/products`);
  const tableCommas = await commaSample(ws);
  const rialProducts = await rialCount(ws);
  await evaluate(ws, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='ویرایش')?.click()`);
  await pause(800);
  const priceBefore = await evaluate(ws, `(() => {
    const el=document.getElementById('price');
    return el ? { value: el.value, readOnly: el.readOnly } : null;
  })()`);
  await evaluate(ws, `(() => { const el=document.getElementById('price'); el.focus(); el.select(); })()`);
  await cdpSend(ws, "Input.insertText", { text: "1250000" });
  await pause(500);
  const priceAfter = await evaluate(ws, `document.getElementById('price')?.value ?? null`);
  results.push({ step: "products", tableCommas, rialProducts, priceBefore, priceAfter });

  // ۲) پرونده سفارش مرحله ۵ — نمایش مبالغ
  await navigate(ws, `http://localhost:${PORT}/orders/PF-UI05`);
  results.push({
    step: "order-money",
    rial: await rialCount(ws),
    commas: await commaSample(ws),
    hasToman: await evaluate(ws, `document.body.innerText.includes('تومان')`),
  });

  // ۳) فرم پیش‌فاکتور جدید — قیمت تومان readOnly
  await navigate(ws, `http://localhost:${PORT}/orders/new`);
  await evaluate(ws, `[...document.querySelectorAll('[role=tab]')].find(t=>t.textContent.trim()==='اقلام')?.click()`);
  await pause(300);
  await evaluate(ws, `(() => {
    const sel=document.querySelector('select[id^="item-product-"]');
    const opt=[...sel.options].find(o=>o.value);
    if(opt){ sel.value=opt.value; sel.dispatchEvent(new Event('change',{bubbles:true})); }
  })()`);
  await pause(500);
  results.push({
    step: "new-order-price",
    price: await evaluate(ws, `(() => {
      const el=document.querySelector('input[id^="item-price-"]');
      return el ? { value: el.value, readOnly: el.readOnly } : null;
    })()`),
    rial: await rialCount(ws),
  });

  // ۴) خرید — قیمت خودکار تومان
  await navigate(ws, `http://localhost:${PORT}/buys?new=1`);
  await evaluate(ws, `(() => {
    const sel=document.querySelector('select[id^="item-"]');
    const opt=[...sel.options].find(o=>o.value);
    if(opt){ sel.value=opt.value; sel.dispatchEvent(new Event('change',{bubbles:true})); }
  })()`);
  await pause(500);
  results.push({
    step: "buy-price",
    price: await evaluate(ws, `(() => {
      const el=[...document.querySelectorAll('input')].find(i=>i.getAttribute('aria-label')==='قیمت خودکار از آخرین خرید');
      return el ? { value: el.value, readOnly: el.readOnly } : null;
    })()`),
    rial: await rialCount(ws),
  });

  // ۵) مالی — نمایش و نبود ریال
  await navigate(ws, `http://localhost:${PORT}/finance`);
  results.push({ step: "finance", rial: await rialCount(ws), commas: await commaSample(ws) });

  // ۶) گزارش‌ها
  await navigate(ws, `http://localhost:${PORT}/reports`);
  results.push({ step: "reports", rial: await rialCount(ws), commas: await commaSample(ws) });

  results.push({ step: "console-errors", errors });
  writeFileSync(resolve(artifacts, "verify-money.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} catch (err) {
  results.push({ step: "fatal", error: String(err?.message ?? err) });
  writeFileSync(resolve(artifacts, "verify-money.json"), JSON.stringify(results, null, 2));
  console.error(String(err?.message ?? err));
} finally {
  chrome.kill();
  server.kill();
  writeFileSync(resolve(artifacts, "server-money.log"), serverLog.join(""));
  await pause(500);
  process.exit(0);
}
