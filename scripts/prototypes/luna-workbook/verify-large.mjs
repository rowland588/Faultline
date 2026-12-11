import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import assert from "node:assert/strict";
const [repo, book, out] = process.argv.slice(2);
const tmp = mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "luna-large-"));
const { chromium } = createRequire(path.resolve(repo) + "/package.json")(
  "playwright",
);
const truth = JSON.parse(readFileSync(book.replace(/\.xlsx$/, ".json")));
let url, api;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("python", ["server.py", "--port", "0", "--state", tmp], {
  stdio: ["ignore", "ignore", "inherit"],
});
let desk, phone;
const get = async () => (await fetch(api)).json();
const results = [],
  scenes = [];
let maxBytes = 0;
const allowed = new Set(["cmd", "fingerprint", "name", "words", "localResult"]);
const failures = [];
function monitor(p) {
  p.on("request", (r) => {
    if (r.method() !== "POST") return;
    const raw = r.postDataBuffer();
    if (!raw) return;
    maxBytes = Math.max(maxBytes, raw.length);
    try {
      assert.equal(r.url(), api);
      const b = JSON.parse(raw);
      assert.ok(Object.keys(b).every((k) => allowed.has(k)));
      assert.ok(raw.length < 20000);
    } catch (e) {
      failures.push(e.message);
    }
  });
}
function pass(text) {
  results.push(text);
  console.log(text);
}
async function scene(title, words, view) {
  let p = await get();
  scenes.push({ title, words, view, project: p });
  return p;
}
async function ask(p, words) {
  await p.locator("#words").fill(words);
  const end = p.waitForResponse(
    (r) => r.url() === api && r.request().method() === "POST",
    { timeout: 360000 },
  );
  await p.locator("#words").press("Enter");
  await end;
  await p.waitForFunction(
    () => document.querySelector("#words").value === "",
    {},
    { timeout: 360000 },
  );
}
const launch = (name, opt = {}) =>
  chromium.launchPersistentContext(path.join(tmp, name), {
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    viewport: { width: 1180, height: 850 },
    args: ["--no-sandbox"],
    ...opt,
  });
try {
  mkdirSync(out, { recursive: true });
  for (let i = 0; i < 80; i++) {
    try {
      url =
        "http://127.0.0.1:" + readFileSync(path.join(tmp, "port.txt"), "utf8");
      api = url + "/project/Alder";
      await get();
      break;
    } catch {
      await sleep(100);
    }
  }
  desk = await launch("desk");
  let page = desk.pages()[0];
  monitor(page);
  await page.goto(url + "/?site=Alder");
  const name = path.basename(book);
  await page.locator("#local").setInputFiles(path.resolve(book));
  await page
    .getByText(
      name + " is ready on this device. What would you like to do with it?",
    )
    .waitFor({ timeout: 90000 });
  let p = await scene("01 · Open the Excel file", "", null);
  assert.ok(truth.bytes > 52428800);
  assert.equal(p.source, "device");
  assert.equal(p.result, null);
  assert.equal(p.guide, null);
  pass("Large local file acknowledged without starting an analysis");
  const purpose = "What is this workbook for?";
  const start = performance.now();
  await ask(page, purpose);
  const readSeconds = Math.round((performance.now() - start) / 1000);
  p = await scene("02 · Understand the workbook", purpose, null);
  assert.equal(p.purpose.sheets, 5);
  assert.ok(p.purpose.identified);
  pass("Workbook purpose identified from the five-sheet file");
  const teach = "Teach my supervisors how to read this workbook.";
  await ask(page, teach);
  p = await scene("03 · Teach the stop log", teach, "guide");
  assert.equal(p.guide.sheet, "Downtime");
  assert.equal(p.guide.ref, "Downtime!F4");
  assert.equal(typeof p.guide.example.Minutes, "number");
  assert.equal(p.result, null);
  pass("Guide uses a real event from the active sheet");
  const loss = "Which line lost the most time last week?";
  await ask(page, loss);
  p = await scene("04 · Check the previous week", loss, "analysis");
  assert.equal(p.result.matched, truth.matched);
  assert.equal(p.result.skipped[0].count, truth.skipped);
  assert.ok(Math.abs(p.result.total - truth.total) < 0.001);
  for (const [line, n] of p.result.lines)
    assert.ok(Math.abs(truth.lines[line] - n) < 0.001);
  assert.equal(p.result.lines.length, Object.keys(truth.lines).length);
  for (const [line, shift, n] of p.result.shifts)
    assert.ok(Math.abs(truth.shifts[line + "|" + shift] - n) < 0.001);
  assert.equal(p.result.shifts.length, Object.keys(truth.shifts).length);
  pass(
    "Date, matched and excluded rows, every line and shift, and overall total reconcile independently",
  );
  await ask(page, "Make a customer report.");
  p = await scene(
    "05 · Keep the customer report",
    "Make a customer report.",
    "report",
  );
  assert.deepEqual(p.report.result, p.result);
  const id = p.report.id;
  await page.locator("#work details").evaluate((e) => (e.open = true));
  await page.pdf({
    path: path.join(out, "Customer-report.pdf"),
    printBackground: true,
    preferCSSPageSize: true,
  });
  pass("Report preserves calculation and source references");
  await ask(page, "Save this dashboard");
  p = await scene(
    "06 · Keep a dashboard snapshot",
    "Save this dashboard",
    "dashboard",
  );
  assert.equal(p.dashboard.mode, "snapshot");
  assert.equal(p.schedule, null);
  assert.deepEqual(p.dashboard.result, p.report.result);
  pass(
    "Snapshot dashboard opens from saved analysis without enabling a schedule",
  );
  await desk.close();
  desk = null;
  writeFileSync(path.join(tmp, "clock.txt"), "2026-12-14T08:00:00+00:00");
  phone = await launch("phone", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  page = phone.pages()[0];
  monitor(page);
  await page.goto(url + "/?site=Alder");
  await page
    .getByRole("button", { name: "Customer report", exact: true })
    .click();
  await page.getByRole("heading", { name: "Downtime findings" }).waitFor();
  await ask(page, loss);
  p = await scene("07 · Reopen from a second device", loss, "report");
  assert.match(p.reply, /original workbook/i);
  assert.equal(p.report.id, id);
  assert.equal(p.result.total, scenes[3].project.result.total);
  await ask(page, "Track this every Monday.");
  p = await scene(
    "08 · Ask for unattended tracking",
    "Track this every Monday.",
    "report",
  );
  assert.equal(p.schedule, null);
  assert.equal(p.runs, 0);
  assert.match(p.reply, /connect the original/i);
  pass(
    "Clean second browser sees the saved report, preserves its date and refuses a fresh unattended calculation",
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: path.join(out, "Phone.png"), fullPage: true });
  await ask(page, "Refresh this dashboard");
  p = await get();
  assert.match(p.reply, /original workbook/i);
  assert.deepEqual(p.dashboard.result, p.report.result);
  pass(
    "Snapshot refresh without the workbook preserves the saved figures and timestamp",
  );
  await phone.close();
  phone = null;
  desk = await launch("desk");
  page = desk.pages()[0];
  monitor(page);
  await page.goto(url + "/?site=Alder");
  writeFileSync(path.join(tmp, "clock.txt"), "2026-12-13T17:00:00+00:00");
  await page.reload();
  await ask(page, loss);
  p = await scene("09 · Recalculate on the original device", loss, "analysis");
  assert.equal(p.report.id, id);
  assert.ok(Math.abs(p.result.total - truth.total) < 0.001);
  assert.match(p.reply, /previous week/);
  pass(
    "Restarted desktop recalculates from its persisted local workbook without a second upload",
  );
  await ask(page, "Refresh this dashboard");
  p = await get();
  assert.equal(p.dashboard.mode, "snapshot");
  assert.equal(p.dashboard.result.total, p.result.total);
  assert.deepEqual(failures, []);
  pass("Requests carry only bounded metadata and requested outputs");
  const replay = readFileSync("index.html", "utf8").replace(
    "<!-- device worker is loaded on demand -->",
    "<script>window.recordedRun=" +
      JSON.stringify(scenes).replaceAll("<", "\\u003c") +
      "</script>",
  );
  writeFileSync(path.join(out, "Large-upload-walkthrough.html"), replay);
  page = await desk.newPage();
  await desk.setOffline(true);
  await page.setContent(replay);
  for (let i = 0; i < scenes.length; i++) {
    await page.locator("#scene").selectOption(String(i));
    assert.equal(
      await page.locator("#reply").innerText(),
      scenes[i].project.reply,
    );
  }
  pass("Recorded walkthrough works offline");
  writeFileSync(
    path.join(out, "checks.json"),
    JSON.stringify(
      {
        truth,
        checks: results,
        readSeconds,
        largestPostBytes: maxBytes,
        fixture: name,
        report: id,
      },
      null,
      2,
    ),
  );
} finally {
  if (phone) await phone.close();
  if (desk) await desk.close();
  server.kill();
}
