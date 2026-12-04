import { input, password, select, confirm } from "@inquirer/prompts";
import { getUserId } from "../../../db/queries/users.js";
import { removeFriendship } from "../../../db/queries/friend_states.js";
import { setTimeout } from "node:timers/promises";
import { leave } from "../menu_helpers.js";

export async function removeFriendMenu(session) {
  const friend_display_name = await input({
    message: "(Display Name/exit):",
  });

  try {
    if (friend_display_name === "exit") return;
    const friend_user_id = await getUserId(friend_display_name);

    await removeFriendship(session.user_id, friend_user_id);
  } catch (error) {
    console.log(error.message);
  }
  await leave();
}
