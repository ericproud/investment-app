import { confirm } from "@inquirer/prompts";
import * as portfolios from "../../db/queries/portfolios.js";
import * as cash from "../../db/queries/cash_transactions.js";
import { createStockTransaction, getStockTransactions } from "../../db/queries/stock_transactions.js";
import { getPortfolioHoldingValues, getPortfolioHoldings } from "../../db/queries/portfolio_holdings.js";
import { getPortfolioCloseHistory } from "../../db/queries/data.js";
import { getPortfolioPricePredictions } from "../../db/queries/predictions.js";
import { formatPricePlot } from "./price_plot.js";
import { choose, textInput, numberInput, symbolInput, dateRange, runAction, leave, printTable } from "./menu_helpers.js";

export async function portfolioMenu(session) {
  console.clear();
  const user = session.user_id;
  while (true) {
    const items = await portfolios.getPortfolios(user);
    const id = await choose("My portfolios:", [
      { name: "Create portfolio", value: "create" },
      ...items.map((item) => ({ name: item.label + " (#" + item.id + ")", value: Number(item.id) })),
    ]);
    if (id === null) return;
    if (id === "create") {
      await runAction(async () => portfolios.createPortfolio(user, await textInput("Portfolio label:", 64)));
      continue;
    }
    console.clear();
    await portfolioDetail(user, id);
  }
}

async function portfolioDetail(user, id) {
  const actions = [
    ["View portfolio and current value", "view"],
    ["Deposit cash", "deposit"],
    ["Withdraw cash", "withdrawal"],
    ["Transfer cash to another portfolio", "transfer"],
    ["Buy stock", "buy"],
    ["Sell stock", "sell"],
    ["Cash history", "cashHistory"],
    ["Stock trade history", "stockHistory"],
    ["Historical closing prices for held stock (table and graph)", "heldHistory"],
    ["Future price predictions for held stock (table and graph)", "heldPrediction"],
    ["Delete portfolio", "delete"],
  ].map(([name, value]) => ({ name, value }));

  while (true) {
    const portfolio = await portfolios.getPortfolio(user, id);
    const action = await choose("Portfolio: " + portfolio[0].label, actions);
    if (action === null) return;
    let deleted = false;
    await runAction(async () => {
      switch (action) {
        case "view":
          const holdingValues = await getPortfolioHoldingValues(user, id);
          if (holdingValues.length > 0) {
            printTable(await getPortfolioHoldingValues(user, id));
          }
          printTable([await portfolios.getPortfolioValue(user, id)]);
          break;
        case "deposit":
        case "withdrawal":
          await cash.makeCashTransactionInPortfolio(user, id, action, await numberInput("Amount:", 0.0001));
          break;
        case "transfer": {
          const destinations = (await portfolios.getPortfolios(user)).filter((row) => Number(row.id) !== id);
          const incoming = await choose(
            "Transfer to:",
            destinations.map((row) => ({
              name: row.label,
              value: Number(row.id),
            })),
          );
          if (incoming !== null) {
            await cash.makeCashTransactionBetweenPortfolios(user, incoming, id, await numberInput("Amount:", 0.0001));
          }
          break;
        }
        case "buy":
        case "sell":
          await createStockTransaction(
            user,
            id,
            await symbolInput(),
            await numberInput("Shares:", 0.000001),
            await numberInput("Share price:", 0),
            action,
          );
          break;
        case "cashHistory":
          printTable(await cash.getCashTransactionsInPortfolio(user, id));
          break;
        case "stockHistory":
          printTable(await getStockTransactions(user, id));
          break;
        case "heldHistory":
        case "heldPrediction": {
          const holdings = await getPortfolioHoldings(user, id);
          if (holdings.length === 0) {
            console.log("No stocks are held in this portfolio.");
            break;
          }
          const symbol = await choose(
            "Select held stock:",
            holdings.map((row) => ({
              name: row.stock_symbol,
              value: row.stock_symbol,
            })),
          );
          if (symbol !== null) {
            const prediction = action === "heldPrediction";
            const query = prediction ? getPortfolioPricePredictions : getPortfolioCloseHistory;
            const rows = await query(user, id, symbol, ...(await dateRange()));
            printTable(rows);
            console.log(formatPricePlot(rows, prediction ? "predicted_close" : "close_price",
              symbol + (prediction ? " - illustrative future close" : " - historical close")));
          }
          break;
        }
        case "delete":
          if (await confirm({ message: "Delete this portfolio?", default: false })) {
            await portfolios.deletePortfolio(user, id);
            deleted = true;
          }
          break;
      }
      await leave();
    });
    if (deleted) return;
  }
}
