import { select } from "@inquirer/prompts";
import { manageFriendshipsMenu } from "./friendships/manage_friendships_menu.js";
import { portfolioMenu } from "./portfolio_menu.js";
import { stockListMenu } from "./stock_list_menu.js";
import { analyticsMenu } from "./analytics_menu.js";
import { runAction } from "./menu_helpers.js";

export async function dashboardMenu(session) {
  console.clear();
  console.log("Dashboard - " + session.display_name);
  const menu = await select({
    message: "Select an option:",
    choices: [
      { name: "Log Out", value: "home" },
      { name: "Manage Friendships", value: "manageFriendships" },
      { name: "My Portfolios", value: "portfolios" },
      { name: "My Stock Lists", value: "stockLists" },
      { name: "View Other Stock Lists", value: "otherStockLists" },
      { name: "Market Data and Analytics", value: "analytics" },
    ],
  });
  if (menu === "home") return "home";
  await runAction(async () => {
    if (menu === "manageFriendships") await manageFriendshipsMenu(session);
    if (menu === "portfolios") await portfolioMenu(session);
    if (menu === "stockLists") await stockListMenu(session, true);
    if (menu === "otherStockLists") await stockListMenu(session, false);
    if (menu === "analytics") await analyticsMenu(session);
  });
  return "dashboard";
}
