// Built against the reviewed Luna revision. Run build.mjs with the checkout path to rebuild.
import { readWorkbook, type WorkbookProfile } from "LUNA/src/lib/workbook/read";
import { MemoryStore } from "LUNA/src/lib/workbook/store";
import { runQuery, sourceRows } from "LUNA/src/lib/workbook/query";

export async function calculate(
  bytes: Uint8Array,
  input: { task: string; start?: string; end?: string },
) {
  const store = new MemoryStore();
  const profile = await readWorkbook(
    { size: bytes.length, read: async (a, b) => bytes.subarray(a, b) },
    store,
    { id: "fixture", name: "Shift log.xlsx" },
  );
  return answer(store, profile, input);
}
export async function answer(
  store: MemoryStore,
  profile: WorkbookProfile,
  input: { task: string; start?: string; end?: string },
) {
  const required = ["Date", "Line", "Shift", "Reason", "Minutes"];
  const candidates = profile.sheets.filter(
    (s) =>
      s.read &&
      !s.partOf &&
      !s.derived &&
      s.state === "visible" &&
      required.every((name) => s.columns.some((c) => c.name === name)),
  );
  if (candidates.length !== 1)
    throw Error(
      candidates.length
        ? "Several visible sheets match the stop log. Choose a single source sheet before calculating."
        : "I could not identify a dated stop log with line, shift, reason and minutes in this workbook.",
    );
  const sheet = candidates[0].name;
  if (input.task === "guide") {
    const sample = await sourceRows(store, profile, {
      sheet,
      columns: required,
      filters: [{ column: "Minutes", op: "gte", value: 0 }],
      limit: 1,
    });
    const row = sample.rows[0];
    if (!row) throw Error("There are no event rows for a worked example.");
    return {
      sheet,
      columns: sample.columns,
      row: row.row,
      example: Object.fromEntries(
        Object.entries(row.cells).map(([name, cell]) => [name, cell.value]),
      ),
      ref: row.cells.Minutes.ref,
    };
  } else {
    const query = {
      sheet,
      filters: [
        {
          column: "Date",
          op: "between" as const,
          from: input.start,
          to: input.end,
        },
      ],
      measures: [{ op: "sum" as const, column: "Minutes" }],
    };
    const lines = await runQuery(store, profile, {
      ...query,
      groupBy: ["Line"],
    });
    const shifts = await runQuery(store, profile, {
      ...query,
      groupBy: ["Line", "Shift"],
    });
    const detail = await sourceRows(store, profile, {
      sheet,
      filters: query.filters,
      columns: ["Line", "Shift", "Minutes"],
      limit: 8,
    });
    return {
      start: input.start,
      end: input.end,
      lines: lines.groups.map((g) => [g.key[0], g.values[0]]),
      shifts: shifts.groups.map((g) => [...g.key, g.values[0]]),
      total: lines.totals[0],
      matched: lines.rowsMatched,
      sheet,
      notes: lines.notes,
      skipped: lines.skipped,
      refs: detail.rows.map((r) => r.cells.Minutes.ref),
    };
  }
}
