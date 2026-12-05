import { db, sql } from '../client.js';
import { dateNumber } from './date_validation.js';
import { getPortfolioHoldings } from './portfolio_holdings.js';

export async function getPricePredictions(stock_symbol, from_date, to_date) {
  const from = dateNumber(from_date);
  const to = dateNumber(to_date);
  if (!stock_symbol || from > to) {
    throw new Error("Invalid prediction range");
  }

  const [model] = await db.query(sql`
    SELECT COUNT(*)::int AS observations, MAX(at_date)::text AS latest_date,
      REGR_SLOPE(close_price, (at_date - DATE '2000-01-01')::double precision) AS slope,
      REGR_INTERCEPT(close_price, (at_date - DATE '2000-01-01')::double precision) AS intercept
    FROM Data
    WHERE stock_symbol = ${stock_symbol};
  `);

  if (model.observations < 2 || model.slope === null || model.intercept === null ||
      !Number.isFinite(Number(model.slope)) || !Number.isFinite(Number(model.intercept))) {
    throw new Error("Insufficient price history for prediction");
  }
  if (from <= dateNumber(model.latest_date)) {
    throw new Error("Prediction dates must be after the latest recorded price");
  }

  const day = 86400000;
  const epoch = Date.parse('2000-01-01T00:00:00Z');
  const result = [];
  for (let time = from; time <= to; time += day) {
    const prediction = Number(model.intercept) + Number(model.slope) * (time - epoch) / day;
    result.push({
      at_date: new Date(time).toISOString().slice(0, 10),
      predicted_close: Math.max(0, prediction),
    });
  }
  return result;
}

export async function getPortfolioPricePredictions(user_id, portfolio_id, stock_symbol, from_date, to_date) {
  const holdings = await getPortfolioHoldings(user_id, portfolio_id);
  if (!holdings.some(row => row.stock_symbol === stock_symbol)) {
    throw new Error("Stock is not held in this portfolio");
  }
  return await getPricePredictions(stock_symbol, from_date, to_date);
}
