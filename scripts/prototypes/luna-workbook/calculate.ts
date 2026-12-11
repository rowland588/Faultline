// Built against the reviewed Luna revision. Run build.mjs with the checkout path to rebuild.
import { readWorkbook } from "LUNA/src/lib/workbook/read";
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
  const sheet = "Stop log";
  if (input.task === "guide") {
    const sample = await sourceRows(store, profile, { sheet, limit: 1 });
    const row = sample.rows[0];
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
      limit: 100,
    });
    return {
      start: input.start,
      end: input.end,
      lines: lines.groups.map((g) => [g.key[0], g.values[0]]),
      shifts: shifts.groups.map((g) => [...g.key, g.values[0]]),
      total: lines.totals[0],
      matched: detail.matched,
      skipped: lines.skipped,
      refs: detail.rows.map((r) => r.cells.Minutes.ref),
    };
  }
}
