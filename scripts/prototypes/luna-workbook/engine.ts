import { readFileSync } from "node:fs";
import { due, periodKey } from "LUNA/supabase/functions/standing-job/clock";
import { calculate } from "./calculate";
const input = JSON.parse(readFileSync(0, "utf8"));
const result =
  input.task === "due"
    ? {
        due: due(input.schedule, input.now),
        period: periodKey("weekly", input.now),
      }
    : await calculate(readFileSync(input.path), input);
console.log(JSON.stringify(result));
