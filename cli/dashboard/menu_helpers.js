import { input, select } from "@inquirer/prompts";
import { dateNumber } from "../../db/queries/date_validation.js";

export async function textInput(message, max = 320) {
  return (
    await input({
      message,
      validate: (value) => (value.trim().length > 0 && value.trim().length <= max) || "Enter a non-empty value (maximum " + max + " characters)",
    })
  ).trim();
}

export async function numberInput(message, min = 0, integer = false, optional = false) {
  const valid = (value) =>
    (optional && value.trim() === "") ||
    (value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= min && (!integer || Number.isSafeInteger(Number(value))));
  const raw = await input({ message, validate: (value) => valid(value) || "Enter a valid number" });
  return optional && raw.trim() === "" ? null : Number(raw);
}

export async function symbolInput() {
  return (await textInput("Stock symbol:", 16)).toUpperCase();
}

export async function dateInput(message) {
  return await input({
    message,
    validate: (value) => {
      try {
        dateNumber(value);
        return true;
      } catch {
        return "Enter a valid calendar date (YYYY-MM-DD)";
      }
    },
  });
}

export async function dateRange() {
  const from = await dateInput("From date (YYYY-MM-DD):");
  const to = await dateInput("To date (YYYY-MM-DD):");
  if (from > to) throw new Error("Invalid date range");
  return [from, to];
}

export async function choose(message, choices) {
  return await select({
    message,
    choices: [...choices, { name: "Go Back", value: null }],
    pageSize: choices.length + 1,
    loop: false,
  });
}

export async function runAction(action) {
  try {
    await action();
  } catch (error) {
    if (error.name === "ExitPromptError") throw error;
    console.error(error.message);
    await leave();
  }
}

export function printStats(stats) {
  console.table(stats.stocks);
  for (const key of ["covariance", "correlation"]) {
    console.log(key);
    console.table(
      stats[key].map((row, i) => ({
        symbol: stats.symbols[i],
        ...Object.fromEntries(stats.symbols.map((symbol, j) => [symbol, row[j]])),
      })),
    );
  }
}

export async function leave() {
  await input({ message: "Press Enter to go back" });
  clearScreen();
}

export function clearScreen() {
  process.stdout.write("\x1b[2J\x1b[3J\x1b[H");
}

export function printTable(rows) {
  console.table(
    rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([key, value]) => {
          if (key.includes("_at")) {
            value = new Date(value).toLocaleString();
          } else if (key.includes("date")) {
            if (typeof value !== "string") value = new Date(value).toLocaleDateString();
          } else if (key.includes("predicted")) {
            value = "$" + Number(value).toFixed(2);
          } else if (key.includes("price")) {
            value = "$" + Number(value).toFixed(2);
          } else if (key.includes("volume")) {
            value = Number(value).toLocaleString();
          } else if (key.includes("id")) {
            value = Number(value);
          } else {
            value = value;
          }
          return [key, value];
        }),
      ),
    ),
  );
}
