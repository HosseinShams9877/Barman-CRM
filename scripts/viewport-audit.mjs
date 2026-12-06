import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { browser } from "./ui-review-cdp.mjs";

const widths = [1920, 1440, 1024, 768, 500, 375, 320];
const output = resolve(process.env.BARMAN_VIEWPORT_OUTPUT ?? ".cache/exact-copy/responsive");
const demoRoot = resolve(".cache/demo-ref/barman-platform/dist");
const app = process.env.BARMAN_REVIEW_APP;
if (app && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(app).hostname)) {
  throw new Error("The CRM browser audit requires a local review server");
}
const sideFilter = process.env.BARMAN_VIEWPORT_SIDE;
const caseFilter = process.env.BARMAN_VIEWPORT_CASES?.split(",").map(Number);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2" };
const audited = (await readFile("docs/reports/FIXED_NAVIGATION_AUDIT.md", "utf8")).split("\n## اختلاف‌های نمای اصلی")[0];
const cases = [];
let role;
for (const line of audited.split(/\r?\n/)) {
  const heading = /^### .*\((\w+)\)$/.exec(line);
  if (heading) role = heading[1];
  const row = /^\| ([^|]+) \| `([^\x60]+)` \| `([^\x60]+)` \|/.exec(line);
  if (role && row) cases.push({ role, label: row[1], demo: row[2], crm: row[3] });
}
if (cases.length !== 54) throw new Error(`Expected 54 audited destination records, found ${cases.length}`);
const additionalFile = process.env.BARMAN_VIEWPORT_ADDITIONAL;
if (additionalFile) {
  cases.push(...JSON.parse(await readFile(additionalFile, "utf8")));
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const file = resolve(demoRoot, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    if (!file.startsWith(demoRoot + sep)) return response.writeHead(404).end();
    const contents = await readFile(file);
    response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(contents);
  } catch {
    response.writeHead(404).end();
  }
});

function measure() {
  const root = document.documentElement;
  const main = document.querySelector("main, .login-page, .print-page");
  const bounds = main?.getBoundingClientRect();
  const appearance = (element) => {
    if (!element) return null;
    const style = getComputedStyle(element);
    return {
      fontSize: style.fontSize, fontWeight: style.fontWeight, color: style.color,
      background: style.backgroundColor, padding: style.padding, gap: style.gap,
    };
  };
  const visibleOffenders = [];
  for (const element of main?.querySelectorAll("*") ?? []) {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || (box.left >= -1 && box.right <= root.clientWidth + 1)) continue;
    let parent = element.parentElement;
    while (parent && parent !== main && !["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(parent).overflowX)) {
      parent = parent.parentElement;
    }
    if (parent === main && visibleOffenders.length < 20) {
      visibleOffenders.push({ element: element.localName, class: element.getAttribute("class"), left: Math.round(box.left), right: Math.round(box.right) });
    }
  }
  const query = new URLSearchParams(location.search);
  if (location.pathname.startsWith("/print/")) query.delete("t");
  const dialog = document.querySelector('dialog[open], [role="dialog"]');
  const dialogBounds = dialog?.getBoundingClientRect();
  return {
    url: location.pathname + (query.size ? "?" + query : "") + location.hash,
    direction: getComputedStyle(main ?? root).direction,
    heading: main?.querySelector("h1,h2")?.textContent?.trim(),
    errors: [...main?.querySelectorAll(".error-state") ?? []].map((node) => node.textContent.trim()),
    font: main && getComputedStyle(main).fontFamily,
    main: appearance(main),
    navigation: appearance(document.querySelector(".sidebar, .depot-menu, aside.side")),
    headingStyle: appearance(main?.querySelector("h1,h2")),
    firstTable: appearance(main?.querySelector("table")),
    firstControl: appearance(main?.querySelector("input, select, button")),
    dialog: dialogBounds && {
      heading: dialog.querySelector("h2,h3")?.textContent?.trim(),
      width: Math.round(dialogBounds.width),
      height: Math.round(dialogBounds.height),
      fits: dialogBounds.left >= -1 && dialogBounds.right <= root.clientWidth + 1 &&
        dialogBounds.top >= -1 && dialogBounds.bottom <= root.clientHeight + 1,
    },
    viewport: root.clientWidth,
    documentWidth: root.scrollWidth,
    mainWidth: bounds && Math.round(bounds.width),
    mainScrollWidth: main?.scrollWidth,
    overflow: root.scrollWidth > root.clientWidth + 1,
    visibleOffenders,
    tableCount: main?.querySelectorAll("table").length,
    tableRowCount: main?.querySelectorAll("tbody tr").length,
  };
}

await mkdir(resolve(output, "screenshots"), { recursive: true });
let session;
try {
  await new Promise((done, reject) => server.once("error", reject).listen(0, "127.0.0.1", done));
  const demo = `http://127.0.0.1:${server.address().port}`;
  const b = session = await browser();
  const evidence = [];
  const setViewport = (width) => b.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
  let authenticatedRole;
  for (const [index, entry] of cases.entries()) {
    if (caseFilter && !caseFilter.includes(index + 1)) continue;
    const result = { ...entry };
    for (const [side, base] of [["demo", demo], ["crm", app]]) {
      if (!base || !entry[side] || (sideFilter && side !== sideFilter)) continue;
      try {
        if (side === "crm" && entry.role !== authenticatedRole && entry.role !== "public") {
          await b.send("Network.clearBrowserCookies");
          await b.navigate(new URL("/login", base).href);
          const status = await b.evaluate(`fetch('/api/auth/login', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: ${JSON.stringify("ui-review-" + entry.role)}, password: 'Review1405!' })
          }).then((response) => response.status)`);
          if (status !== 200) throw new Error(`Review fixture sign-in returned HTTP ${status}`);
          authenticatedRole = entry.role;
        }
        if (side === "crm" && entry.role === "public") {
          await b.send("Network.clearBrowserCookies");
          authenticatedRole = undefined;
        }
        await setViewport(widths[0]);
        const target = new URL(entry[side], base);
        if (side === "crm" && entry.printOrderId) {
          const endpoint = "/api/orders/" + encodeURIComponent(entry.printOrderId) + "/print-token";
          const token = await b.evaluate(`fetch(${JSON.stringify(endpoint)}, { method: 'POST' })
            .then(async (response) => response.ok ? (await response.json()).token : null)`);
          if (!token) throw new Error("Isolated review account could not get a print token");
          target.searchParams.set("t", token);
        }
        await b.navigate(target.href);
        await b.waitFor("!!document.querySelector('main, .login-page, .print-page') && !document.querySelector('main .loading-state')");
        if (side === "demo" && entry.demoOpenSelector) {
          const selector = JSON.stringify(entry.demoOpenSelector);
          await b.waitFor(`!!document.querySelector(${selector})`);
          await b.evaluate(`document.querySelector(${selector}).click()`);
          await b.waitFor("!!document.querySelector('dialog[open]')");
        }
        if (side === "crm" && entry.role !== "public" && await b.evaluate("location.pathname === '/login'")) {
          throw new Error("CRM redirected to login");
        }
        result[side + "Viewports"] = [];
        for (const width of widths) {
          await setViewport(width);
          await b.evaluate("document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))");
          const dimensions = await b.evaluate(`(${measure})()`);
          const { data } = await b.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
          const screenshot = `${index + 1}-${entry.role}-${side}-${width}.png`;
          await writeFile(resolve(output, "screenshots", screenshot), Buffer.from(data, "base64"));
          result[side + "Viewports"].push({ width, screenshot, ...dimensions });
        }
        result[side + "PageErrors"] = b.errors().filter(({ type, url }) =>
          type === "exception" || (type === "http" && !url?.endsWith("/favicon.ico")),
        );
      } catch (error) {
        result[side + "Error"] = error.message;
      }
    }
    evidence.push(result);
    await writeFile(resolve(output, "viewports.json"), JSON.stringify(evidence, null, 2));
    console.log(`${index + 1} ${entry.role} ${entry.demo ?? entry.crm} demo=${result.demoViewports?.length ?? 0} crm=${result.crmViewports?.length ?? 0}`);
  }
  if (evidence.some((entry) => entry.demoError || entry.crmError || entry.crmViewports?.some(({ overflow }) => overflow))) {
    process.exitCode = 1;
  }
} finally {
  session?.close();
  server.close();
}
