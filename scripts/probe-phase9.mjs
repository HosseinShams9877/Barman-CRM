import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const artifacts = resolve(root, ".cache/verify");
mkdirSync(artifacts, { recursive: true });
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const PORT = 3159;
const DB = `file:${resolve(root, ".cache/ui-parity/review.db").replaceAll("\\", "/")}`;

const server = spawn("npx.cmd", ["next", "start", "-p", String(PORT)], {
  cwd: root,
  shell: true,
  env: { ...process.env, DATABASE_URL: DB, NODE_ENV: "production" },
  stdio: ["ignore", "pipe", "pipe"],
});
const log = [];
server.stdout.on("data", (d) => log.push(d.toString()));
server.stderr.on("data", (d) => log.push(d.toString()));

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

async function main() {
  const up = await waitServer();
  console.log("server up:", up);

  // ورود با curl-like fetch و نگه‌داری کوکی
  const cookieJar = [];
  const login = await fetch(`http://localhost:${PORT}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "ui-review-management", password: "Review1405!" }),
  });
  const setCookie = login.headers.get("set-cookie");
  if (setCookie) cookieJar.push(setCookie.split(";")[0]);
  console.log("login status:", login.status);

  const apis = [
    "/api/auth/me",
    "/api/home/summary",
    "/api/orders?page=1&pageSize=5",
    "/api/orders?page=1&pageSize=5&task=approve",
    "/api/customers?page=1&pageSize=5",
    "/api/stock",
    "/api/buys?page=1&pageSize=5",
    "/api/finance/receivables",
    "/api/finance/payables",
    "/api/finance/cheques?direction=pay",
    "/api/moves?page=1&pageSize=5",
    "/api/jobs?page=1&pageSize=5",
    "/api/leads?page=1&pageSize=5",
    "/api/catalog/products",
    "/api/catalog/materials",
    "/api/admin/users",
  ];
  const out = {};
  for (const api of apis) {
    try {
      const res = await fetch(`http://localhost:${PORT}${api}`, {
        headers: { cookie: cookieJar.join("; ") },
      });
      const text = await res.text();
      out[api] = { status: res.status, body: text.slice(0, 400) };
      console.log(api, res.status);
    } catch (err) {
      out[api] = { status: "fetch-error", error: String(err) };
      console.log(api, "ERR", String(err).slice(0, 100));
    }
  }
  writeFileSync(resolve(artifacts, "api-probe.json"), JSON.stringify(out, null, 2));
}

try {
  await main();
} finally {
  server.kill();
  writeFileSync(resolve(artifacts, "server-probe.log"), log.join(""));
  await pause(800);
}
