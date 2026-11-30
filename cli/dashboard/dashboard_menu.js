import { input, password, select, confirm } from "@inquirer/prompts";
import { manageFriendshipsMenu } from "./friendships/manage_friendships_menu.js";

export async function dashboardMenu(session) {
  console.clear();
  console.log("Dashboard");

  let menu = await select({
    message: "Select an option:",
    choices: [
      { name: "Go Back", value: "home" },
      { name: "Manage Friendships", value: "manageFriendships" },
      { name: "My Portfolios", value: "portfolios" },
      { name: "My Stock Lists", value: "stockLists" },
      { name: "View Others Stock Lists", value: "otherStockLists" },
      { name: "View Stock Data", value: "stockData" },
      { name: "View Stock Pair Data", value: "stockPairData" },
    ],
  });

  if (menu === "manageFriendships") {
    menu = await manageFriendshipsMenu(session);
  }
}
