import { confirm } from "@inquirer/prompts";
import * as lists from "../../db/queries/stock_lists.js";
import * as shares from "../../db/queries/stock_list_shares.js";
import * as reviews from "../../db/queries/stock_list_reviews.js";
import { getUserId } from "../../db/queries/users.js";
import { choose, textInput, numberInput, symbolInput, runAction, leave, printTable } from "./menu_helpers.js";

export async function stockListMenu(session, ownedOnly) {
  console.clear();
  const user = session.user_id;
  while (true) {
    const rows = (await lists.getViewableStockLists(user)).filter((row) => (Number(row.user_id) === Number(user)) === ownedOnly);
    const options = rows.map((row) => ({
      name: row.label + " [" + row.visibility + "]",
      value: Number(row.id),
    }));
    if (ownedOnly) options.unshift({ name: "Create private stock list", value: "create" });
    if (ownedOnly) options.unshift({ name: "My reviews (including formerly accessible lists)", value: "myReviews" });
    const id = await choose("Stock lists:", options);
    if (id === null) return;
    if (id === "create") {
      await runAction(async () => lists.createStockList(user, await textInput("List label:", 128), false));
      continue;
    }
    if (id === "myReviews") {
      await runAction(async () => {
        const ownReviews = await reviews.getMyStockListReviews(user);
        printTable(ownReviews);
        if (ownReviews.length === 0) {
          await leave();
          return;
        }
        const reviewList = await choose(
          "Select your review to delete:",
          ownReviews.map((row) => ({
            name: "List with name: " + row.stock_list_name + ", Id: " + row.stock_list_id,
            value: Number(row.stock_list_id),
          })),
        );
        if (reviewList !== null && (await confirm({ message: "Delete your review?", default: false }))) {
          await reviews.deleteStockListReview(user, reviewList);
        }
        await leave();
      });
      continue;
    }
    await listDetail(user, id, ownedOnly);
  }
}

async function listDetail(user, id, owned) {
  const actions = [
    ["View holdings", "view"],
    ["View reviews", "reviews"],
    ["Write or update my review", "review"],
    ["Delete my review", "deleteReview"],
  ];
  if (owned)
    actions.push(
      ["Rename list", "rename"],
      ["Add or update holding", "setHolding"],
      ["Remove holding", "removeHolding"],
      ["Change public/private status", "visibility"],
      ["Share with a friend", "share"],
      ["Revoke share", "unshare"],
      ["View recipients", "recipients"],
      ["Delete list", "delete"],
      ["Delete a review on this list", "moderateReview"],
    );

  while (true) {
    const action = await choose(
      "Stock list #" + id,
      actions.map(([name, value]) => ({ name, value })),
    );
    if (action === null) return;
    let deleted = false;
    await runAction(async () => {
      switch (action) {
        case "view":
          printTable(await lists.getStockListHoldings(user, id));
          break;
        case "reviews":
          printTable(await reviews.getStockListReviews(user, id));
          break;
        case "review":
          await reviews.createStockListReview(user, id, await textInput("Review:", 4000));
          break;
        case "deleteReview":
          await reviews.deleteStockListReview(user, id);
          break;
        case "moderateReview": {
          const entries = await reviews.getStockListReviews(user, id);
          if (!entries.length) {
            console.log("No reviews to delete.");
            break;
          }
          const reviewer = await choose("Select review to delete:", entries.map(row => ({
            name: "Reviewer #" + row.reviewer_user_id + ": " +
              row.review_body.replace(/\s+/g, " ").slice(0, 80),
            value: Number(row.reviewer_user_id),
          })));
          if (reviewer !== null && await confirm({ message: "Delete this review?", default: false })) {
            await reviews.deleteStockListReview(user, id, reviewer);
          }
          break;
        }
        case "rename":
          await lists.renameStockList(user, id, await textInput("New label:", 128));
          break;
        case "setHolding":
          await lists.setStockListHolding(user, id, await symbolInput(), await numberInput("Shares:", 0.000001));
          break;
        case "removeHolding":
          await lists.removeStockListHolding(user, id, await symbolInput());
          break;
        case "visibility":
          await lists.changeStockListPublicStatus(user, id, await confirm({ message: "input y for public, N for private:", default: false }));
          break;
        case "share":
          await shares.shareStockList(user, await getUserId(await textInput("Friend display name:", 64)), id);
          break;
        case "unshare":
          await shares.unshareStockList(user, await getUserId(await textInput("Recipient display name:", 64)), id);
          break;
        case "recipients":
          printTable(await shares.getStockListShares(user, id));
          break;
        case "delete":
          if (await confirm({ message: "Delete this list?", default: false })) {
            await lists.deleteStockList(user, id);
            deleted = true;
          }
          break;
      }
      await leave();
    });
    if (deleted) {
      await leave();
      return;
    }
  }
}
