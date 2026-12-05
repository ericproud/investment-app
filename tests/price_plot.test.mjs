import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPricePlot } from "../cli/dashboard/price_plot.js";

test("plot uses calendar dates and shows endpoints", () => {
  const rows = [{ at_date: "2020-01-01", close_price: 10 }, { at_date: "2020-01-02", close_price: 15 },
    { at_date: "2020-01-05", close_price: 20 }];
  const plot = formatPricePlot(rows, "close_price", "Historical close", 41, 5);
  assert.match(plot, /Historical close/);
  assert.match(plot, /2020-01-01.*2020-01-05/);
  const grid = plot.split("\n").slice(2, 7).map(line => line.split("|")[1]);
  assert.equal(grid[0][40], "*");
  assert.equal(grid[4][0], "*");
  assert.equal(grid[2][10], "*");
});
test("empty, one-point, constant and predicted data are supported", () => {
  assert.match(formatPricePlot([], "close_price", "History"), /No price observations/);
  assert.match(formatPricePlot([{ at_date: "2020-01-01", close_price: 0 }], "close_price", "History"), /\*/);
  const plot = formatPricePlot([{ at_date: "2020-01-08", predicted_close: 24 },
    { at_date: "2020-01-09", predicted_close: 24 }], "predicted_close", "Prediction");
  assert.match(plot, /24/);
  assert.match(plot, /\*\.+\*/);
});
