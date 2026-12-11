import { fromBlob, zipIndex } from "LUNA/src/lib/workbook/zip";
import { readWorkbook, type WorkbookProfile } from "LUNA/src/lib/workbook/read";
import { MemoryStore } from "LUNA/src/lib/workbook/store";
import { workbookPurpose } from "LUNA/src/lib/workbook/purpose";
import { answer } from "./calculate";
let file: File,
  store: MemoryStore,
  parsed: Promise<WorkbookProfile> | undefined;
self.onmessage = async ({ data }) => {
  const { id, task } = data;
  try {
    if (task === "validate") {
      try {
        const entries = await zipIndex(fromBlob(data.file));
        if (!entries.some((entry) => entry.name === "xl/workbook.xml"))
          throw Error();
      } catch {
        throw Error(
          "I couldn’t open this Excel file. Choose a readable .xlsx workbook.",
        );
      }
      self.postMessage({ id, ok: true });
      return;
    }
    if (task === "attach") {
      file = data.file;
      store = new MemoryStore();
      parsed = undefined;
      self.postMessage({ id, ok: true });
      return;
    }
    parsed ??= readWorkbook(fromBlob(file), store, {
      id: "device",
      name: file.name,
    });
    const profile = await parsed;
    const result =
      task === "purpose"
        ? {
            ...workbookPurpose(profile),
            sheets: profile.sheets.filter((s) => !s.partOf && !s.derived)
              .length,
          }
        : await answer(store, profile, data);
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
