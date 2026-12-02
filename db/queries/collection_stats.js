import { getPortfolioHoldings } from './portfolio_holdings.js';
import { getStockList } from './stock_lists.js';
import { getStockStat } from './stock_stats.js';
import { getStockPairStats } from './stock_pair_stats.js';
import { validateDateRange } from './date_validation.js';

async function collectionStats(holdings, from_date, to_date) {
  validateDateRange(from_date, to_date);

  const symbols = [...new Set(holdings.map(row => row.stock_symbol).filter(Boolean))].sort();
  const stocks = [];
  const covariance = symbols.map(() => Array(symbols.length).fill(null));
  const correlation = symbols.map(() => Array(symbols.length).fill(null));

  for (const symbol of symbols) {
    stocks.push({ stock_symbol: symbol, ...await getStockStat(symbol, from_date, to_date) });
  }

  for (let i = 0; i < symbols.length; i++) {
    for (let j = i; j < symbols.length; j++) {
      const pair = await getStockPairStats(symbols[i], symbols[j], from_date, to_date);
      covariance[i][j] = covariance[j][i] = Number(pair.covariance);
      correlation[i][j] = correlation[j][i] = Number(pair.correlation);
    }
  }

  return { symbols, stocks, covariance, correlation };
}

export async function getPortfolioStats(user_id, portfolio_id, from_date, to_date) {
  const holdings = await getPortfolioHoldings(user_id, portfolio_id);
  return await collectionStats(holdings, from_date, to_date);
}

export async function getStockListStats(user_id, stock_list_id, from_date, to_date) {
  const holdings = await getStockList(user_id, stock_list_id);
  return await collectionStats(holdings, from_date, to_date);
}
