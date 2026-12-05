// Terminal-friendly plot; dates are spaced by elapsed calendar time.
export function formatPricePlot(rows, field, title, width = 61, height = 11) {
  const points = rows.map(row => ({
    date: typeof row.at_date === "string" ? row.at_date.slice(0, 10) : row.at_date.toISOString().slice(0, 10),
    value: row[field] == null ? NaN : Number(row[field]),
  })).map(point => ({ ...point, time: Date.parse(point.date + "T00:00:00Z") }))
    .filter(point => Number.isFinite(point.time) && Number.isFinite(point.value))
    .sort((a, b) => a.time - b.time);
  if (!points.length) return title + "\nNo price observations in this interval.";
  width = Math.max(25, Math.min(80, Math.floor(width)));
  height = Math.max(3, Math.min(20, Math.floor(height)));
  const low = points.reduce((m, p) => Math.min(m, p.value), Infinity);
  const high = points.reduce((m, p) => Math.max(m, p.value), -Infinity);
  const first = points[0], last = points[points.length - 1];
  const span = last.time - first.time;
  const range = high - low;
  const grid = Array.from({ length: height }, () => Array(width).fill(" "));
  const coords = points.map(p => ({
    x: span ? Math.round((p.time - first.time) / span * (width - 1)) : Math.floor(width / 2),
    y: range ? Math.round((high - p.value) / range * (height - 1)) : Math.floor(height / 2),
  }));
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let s = 0; s <= steps && steps > 0; s++) {
      const x = Math.round(a.x + (b.x - a.x) * s / steps);
      const y = Math.round(a.y + (b.y - a.y) * s / steps);
      grid[y][x] = ".";
    }
  }
  for (const { x, y } of coords) grid[y][x] = "*";
  const number = n => Number(n.toPrecision(6)).toString();
  const labels = Array.from({ length: height }, (_, y) => number(high - range * y / (height - 1)));
  const indent = Math.max(...labels.map(label => label.length), 3);
  const lines = [title, "Close price (USD)"];
  grid.forEach((row, y) => lines.push(labels[y].padStart(indent) + " |" + row.join("") + "|"));
  lines.push(" ".repeat(indent + 1) + "+" + "-".repeat(width) + "+");
  const dates = first.date === last.date
    ? first.date
    : first.date + " ".repeat(width - first.date.length - last.date.length) + last.date;
  lines.push(" ".repeat(indent + 2) + dates);
  lines.push("* observed/calculated point; . connects points (not additional observations)");
  return lines.join("\n");
}
