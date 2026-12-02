import { getStocks, createStock } from "../../db/queries/stocks.js";
import { getCloseHistory, getData, addNewData } from "../../db/queries/data.js";
import { getStockStat } from "../../db/queries/stock_stats.js";
import { getStockPairStats } from "../../db/queries/stock_pair_stats.js";
import { getPricePredictions } from "../../db/queries/predictions.js";
import { getPortfolioStats, getStockListStats } from "../../db/queries/collection_stats.js";
import { getPortfolios } from "../../db/queries/portfolios.js";
import { getViewableStockLists } from "../../db/queries/stock_lists.js";
import { choose, symbolInput, dateInput, dateRange, numberInput, printStats, runAction } from "./menu_helpers.js";

export async function analyticsMenu(session) {
  const user = session.user_id;
  const actions = [
    ["List stock symbols", "symbols"], ["Register new stock symbol", "newStock"],
    ["View daily prices", "data"], ["View closing price history", "history"],
    ["Add daily price", "add"], ["Stock statistics", "stockStats"],
    ["Pair statistics", "pairStats"], ["Portfolio statistics", "portfolioStats"],
    ["Stock list statistics", "listStats"], ["Future price prediction", "prediction"],
  ].map(([name, value]) => ({ name, value }));
  while (true) {
    const action = await choose("Market data and analytics:", actions);
    if (action === null) return;
    await runAction(async () => {
      switch (action) {
        case "symbols": console.table(await getStocks()); break;
        case "newStock": await createStock(await symbolInput()); break;
        case "data": console.table(await getData(await symbolInput(), ...await dateRange())); break;
        case "history": console.table(await getCloseHistory(await symbolInput(), ...await dateRange())); break;
        case "add":
          await addNewData(await symbolInput(), await dateInput("Observation date:"),
            await numberInput("Open (blank if unknown):", 0, false, true), await numberInput("Close:", 0),
            await numberInput("High (blank if unknown):", 0, false, true),
            await numberInput("Low (blank if unknown):", 0, false, true),
            await numberInput("Volume:", 0, true));
          break;
        case "stockStats": console.table([await getStockStat(await symbolInput(), ...await dateRange())]); break;
        case "pairStats":
          console.table([await getStockPairStats(await symbolInput(), await symbolInput(), ...await dateRange())]);
          break;
        case "portfolioStats":
        case "listStats": {
          const isPortfolio = action === "portfolioStats";
          const rows = isPortfolio ? await getPortfolios(user) : await getViewableStockLists(user);
          const id = await choose("Select collection:", rows.map(row => ({
            name: row.label + " (#" + row.id + ")", value: Number(row.id),
          })));
          if (id !== null) {
            const fn = isPortfolio ? getPortfolioStats : getStockListStats;
            printStats(await fn(user, id, ...await dateRange()));
          }
          break;
        }
        case "prediction":
          console.log("Illustrative linear extrapolation, not a market forecast.");
          console.table(await getPricePredictions(await symbolInput(), ...await dateRange()));
          break;
      }
    });
  }
}
