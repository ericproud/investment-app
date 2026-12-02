import { sql } from '../client.js';

export async function invalidatePriceStats(tx, stock_symbol) {
  // Market returns are used in every cached beta.
  await tx.query(sql`DELETE FROM StockStats;`);
  await tx.query(sql`
    DELETE FROM StockPairStats
    WHERE low_stock_symbol = ${stock_symbol}
       OR high_stock_symbol = ${stock_symbol};
  `);
}
