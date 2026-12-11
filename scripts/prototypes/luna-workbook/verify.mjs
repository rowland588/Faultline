import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  renameSync,
  mkdirSync,
} from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { once } from "node:events";
const require = createRequire(
  path.resolve(process.argv[2] ?? ".") + "/package.json",
);
const { chromium } = require("playwright");
const port = Number(process.env.PROOF_PORT || 4397),
  url = "http://127.0.0.1:" + port;
const state = mkdtempSync(path.join(tmpdir(), "luna-weekly-")),
  dest = path.resolve(process.argv[3] || "evidence");
mkdirSync(dest, { recursive: true });
const checks = [],
  scenes = [];
function check(label, fn) {
  fn();
  checks.push(label);
}
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 180; i++) {
    try {
      const result = await fn();
      if (result) return result;
    } catch {}
    await nap(100);
  }
  throw Error("Timed out waiting for " + fn);
}
let server, browser;
const get = async (site = "Juniper") =>
  (await fetch(url + "/project/" + site)).json();
function start() {
  server = spawn(
    "python",
    ["server.py", "--port", String(port), "--state", state],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  return until(() => get());
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode) return;
  const done = once(server, "exit");
  server.kill();
  await done;
}
function clock(t) {
  const tmp = path.join(state, "new-clock");
  writeFileSync(tmp, t);
  renameSync(tmp, path.join(state, "clock.txt"));
}
function calc(file, start, end) {
  return JSON.parse(
    execFileSync("node", ["engine.mjs"], {
      input: JSON.stringify({ task: "analysis", path: file, start, end }),
      encoding: "utf8",
    }),
  );
}
async function capture(title, words, view, site = "Juniper") {
  const project = await get(site);
  scenes.push({ title, words, view, project });
  return project;
}
async function ask(page, text) {
  console.log("Request:", text);
  await page.locator("#words").fill(text);
  const done = page.waitForResponse(
    (r) => r.url().includes("/project/") && r.request().method() === "POST",
  );
  await page.locator("#words").press("Enter");
  const r = await done;
  assert.equal(r.status(), 200);
  await page.waitForFunction(
    () => document.querySelector("#words").value === "",
  );
}
async function launch() {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  return browser;
}
try {
  await start();
  await launch();
  let desktop = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  await desktop.goto(url);
  await desktop
    .getByRole("button", { name: "Connect sample workbook" })
    .click();
  await desktop
    .getByText("Shift log.xlsx is ready. What would you like to do with it?")
    .waitFor();
  let p = await capture("01 · Connect the workbook", "", null);
  check(
    "A bare connection acknowledges the workbook and creates no analysis, guide, report or schedule",
    () => {
      for (const key of ["result", "guide", "report", "schedule"])
        assert.equal(p[key], null);
    },
  );
  const training = "Teach my supervisors how to read this workbook.";
  await ask(desktop, training);
  await desktop.getByText("Read one recorded stop").waitFor();
  p = await capture("02 · Ask for a supervisor guide", training, "guide");
  check(
    "Training goes directly to a source-grounded guide and starts no downtime analysis",
    () => {
      assert.equal(p.result, null);
      assert.equal(p.guide.ref, "Stop log!E2");
      assert.equal(p.guide.example.Minutes, 42);
      assert.equal(p.guide.example.Reason, "Label change");
    },
  );
  const loss = "Which line lost the most time last week?";
  await ask(desktop, loss);
  p = await capture("03 · Compare the lines and shifts", loss, "analysis");
  check(
    "Previous week filter and line and shift sums agree with the fixture",
    () => {
      assert.equal(p.result.total, 105);
      assert.deepEqual(p.result.lines, [
        ["Line A", 70],
        ["Line B", 35],
      ]);
      assert.deepEqual(p.result.shifts, [
        ["Line A", "Days", 42],
        ["Line A", "Nights", 28],
        ["Line B", "Days", 20],
        ["Line B", "Nights", 15],
      ]);
      assert.equal(p.result.matched, 4);
      assert.deepEqual(p.result.refs, [
        "Stop log!E2",
        "Stop log!E3",
        "Stop log!E4",
        "Stop log!E5",
      ]);
    },
  );
  await ask(desktop, "Make a customer report.");
  p = await capture(
    "04 · Save the customer report",
    "Make a customer report.",
    "report",
  );
  check(
    "The saved report retains the exact evidence, dates and customer project",
    () => {
      assert.deepEqual(p.report.result, p.result);
      assert.equal(p.report.id, "Juniper-report");
    },
  );
  await ask(
    desktop,
    "Show the shift split, make a customer report and track this every Monday.",
  );
  p = await capture(
    "05 · Request a weekly refresh",
    "Show the shift split, make a customer report and track this every Monday.",
    "report",
  );
  check(
    "A compound request prepares the report and waits for scheduling consent",
    () => {
      assert.equal(p.pending, true);
      assert.equal(p.schedule, null);
      assert.equal(p.runs, 0);
    },
  );
  await ask(desktop, "No");
  p = await get();
  check("Declining creates no schedule", () => {
    assert.equal(p.pending, false);
    assert.equal(p.schedule, null);
  });
  await ask(desktop, "Track this every Monday.");
  await ask(desktop, "Yes");
  await ask(desktop, "Yes");
  p = await capture(
    "06 · Confirm the dashboard",
    "Yes, track it.",
    "dashboard",
  );
  check(
    "A repeated confirmation retains one dashboard and one weekly schedule",
    () => {
      assert.equal(p.dashboard.id, "Juniper-weekly");
      assert.equal(p.runs, 0);
      assert.equal(p.schedule.weekday, 1);
      assert.equal(p.schedule.hour, 8);
    },
  );
  await browser.close();
  browser = null;
  await stop();
  await start();
  const first = calc("fixtures/connected.xlsx", "2026-12-07", "2026-12-13"),
    updated = calc("fixtures/revised.xlsx", "2026-12-07", "2026-12-13");
  check(
    "A 45-minute amendment changes the upcoming week from 85 to 130 minutes",
    () => {
      assert.equal(first.total, 85);
      assert.equal(updated.total, 130);
    },
  );
  copyFileSync("fixtures/revised.xlsx", path.join(state, "Juniper.xlsx"));
  clock("2026-12-14T07:59:00+00:00");
  await until(
    async () => (await get()).evaluated === "2026-12-14T07:59:00+00:00",
  );
  p = await get();
  check(
    "No refresh before the confirmed time and the Monday schedule survives a service restart",
    () => {
      assert.equal(p.runs, 0);
      assert.equal(p.schedule.weekday, 1);
    },
  );
  clock("2026-12-14T08:00:00+00:00");
  await until(async () => (await get()).runs === 1);
  p = await get();
  check(
    "With every browser closed, the worker refreshes the same dashboard from the amended source",
    () => {
      assert.equal(p.dashboard.id, "Juniper-weekly");
      assert.equal(p.dashboard.result.total, 130);
      assert.deepEqual(p.dashboard.result.lines, [
        ["Line B", 95],
        ["Line A", 35],
      ]);
      assert.equal(p.dashboard.result.refs.at(-1), "Stop log!E10");
      assert.equal(p.dashboard.checked, "2026-12-14T08:00:00+00:00");
    },
  );
  clock("2026-12-14T09:00:00+00:00");
  await until(
    async () => (await get()).evaluated === "2026-12-14T09:00:00+00:00",
  );
  assert.equal((await get()).runs, 1);
  checks.push("The second eligible check creates no duplicate refresh");
  await launch();
  let phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    deviceScaleFactor: 1,
  });
  await phone.goto(url);
  await phone.getByRole("button", { name: "Weekly dashboard" }).click();
  await phone.getByText("130 minutes recorded").waitFor();
  check(
    "A clean phone browser opens the same revised dashboard without desktop storage",
    () => {
      assert.equal(p.runs, 1);
    },
  );
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await phone.screenshot({
    path: path.join(dest, "Phone-dashboard.png"),
    fullPage: true,
  });
  await capture(
    "07 · Reopen on a phone after Monday’s refresh",
    "",
    "dashboard",
  );
  await phone
    .getByRole("button", { name: "Customer report", exact: true })
    .click();
  await phone.getByText("105 minutes recorded").waitFor();
  check(
    "The historical customer report keeps its original 105 minutes and evidence",
    () => {
      assert.deepEqual(p.report.result.refs, [
        "Stop log!E2",
        "Stop log!E3",
        "Stop log!E4",
        "Stop log!E5",
      ]);
      assert.equal(p.report.result.total, 105);
    },
  );
  const page = await browser.newPage({
    viewport: { width: 1100, height: 800 },
  });
  await page.goto(url + "/?site=Alder");
  await page
    .locator("#local")
    .setInputFiles({
      name: "Damaged.xlsx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("not a workbook"),
    });
  await page
    .getByText(
      "I couldn’t open this Excel file. Choose a readable .xlsx workbook.",
    )
    .waitFor();
  assert.equal((await get("Alder")).source, null);
  checks.push(
    "A damaged file gets an explanation and never becomes the project source",
  );
  await page.locator("#local").setInputFiles("fixtures/other-site.xlsx");
  await page
    .getByText(
      "other-site.xlsx is ready on this device. What would you like to do with it?",
    )
    .waitFor();
  // Use the fixture's first reporting week for the device-only example.
  clock("2026-12-13T17:30:00+00:00");
  await page.reload();
  await page.locator("#words").waitFor();
  await ask(page, loss);
  p = await get("Alder");
  check(
    "A device workbook survives reload and returns only its own project’s 900 minutes",
    () => {
      assert.deepEqual(p.result.lines, [["Line Z", 900]]);
      assert.equal(p.source, "device");
    },
  );
  await ask(page, "Make a customer report.");
  await page.close();
  const devicePhone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  await devicePhone.goto(url + "/?site=Alder");
  await devicePhone.getByText("900 minutes recorded").waitFor();
  await ask(devicePhone, loss);
  await devicePhone
    .getByText(
      "I can show the saved figures. Reopen the original workbook to calculate a new answer.",
    )
    .waitFor();
  await ask(devicePhone, "Track this every Monday.");
  p = await capture(
    "08 · When the original is on one device",
    "Track this every Monday.",
    "report",
    "Alder",
  );
  check(
    "A fresh device reads the saved answer, identifies missing bytes and refuses unattended tracking",
    () => {
      assert.equal(p.report.result.total, 900);
      assert.equal(p.schedule, null);
      assert.match(p.reply, /connect the original/i);
    },
  );
  await devicePhone.locator("#local").setInputFiles("fixtures/revised.xlsx");
  await devicePhone
    .getByText("Choose the original workbook for this project.")
    .waitFor();
  await devicePhone.locator("#local").setInputFiles("fixtures/other-site.xlsx");
  await devicePhone
    .getByText(
      "other-site.xlsx is ready on this device. What would you like to do with it?",
    )
    .waitFor();
  await ask(devicePhone, loss);
  const restored = await get("Alder"),
    independent = await get();
  check(
    "Resumption rejects a different workbook and recalculates with the matching original",
    () => {
      assert.equal(restored.result.total, 900);
      assert.equal(independent.dashboard.result.total, 130);
    },
  );
  const recording = JSON.stringify(scenes).replaceAll("<", "\\u003c");
  const replay = readFileSync("index.html", "utf8").replace(
    "<!-- device worker is loaded on demand -->",
    "<script>window.recordedRun=" + recording + "</script>",
  );
  const replayPath = path.join(dest, "Luna-workbook-walkthrough.html");
  writeFileSync(replayPath, replay);
  const reader = await browser.newPage({
    viewport: { width: 1100, height: 850 },
  });
  await reader.context().setOffline(true);
  await reader.setContent(readFileSync(replayPath, "utf8"));
  for (let i = 0; i < scenes.length; i++) {
    await reader.locator("#scene").selectOption(String(i));
    await reader.getByText(scenes[i].project.reply, { exact: true }).waitFor();
  }
  await reader.locator("#scene").selectOption("1");
  await reader.screenshot({
    path: path.join(dest, "Supervisor-guide.png"),
    fullPage: true,
  });
  await reader.locator("#scene").selectOption("3");
  await reader.locator("#work details").evaluate((el) => (el.open = true));
  await reader.pdf({
    path: path.join(dest, "Customer-report.pdf"),
    printBackground: true,
    preferCSSPageSize: true,
  });
  checks.push(
    "Standalone walkthrough opens offline and every captured step renders",
  );
  writeFileSync(
    path.join(dest, "results.json"),
    JSON.stringify(
      {
        sourceCommit: "731f98bc70bae5b056fb223babefe73cc9e7beef",
        checks,
        baseline: first.total,
        amended: updated.total,
        scenes,
      },
      null,
      2,
    ),
  );
  console.log(checks.length + " verified checks · " + dest);
} finally {
  if (browser) await browser.close();
  await stop();
}
