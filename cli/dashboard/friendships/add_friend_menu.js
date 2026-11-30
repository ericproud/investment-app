import { input, password, select, confirm } from "@inquirer/prompts";
import { getUserId } from "../../../db/queries/users.js";
import { sendFriendRequest } from "../../../db/queries/friend_states.js";
import { setTimeout } from "node:timers/promises";
import { manageFriendshipsMenu } from "./manage_friendships_menu.js";

export async function addFriendMenu(session) {
  const friend_display_name = await input({
    message: "Display Name:",
  });

  let menu = "manageFriendships";
  try {
    const friend_user_id = await getUserId(friend_display_name);

    await sendFriendRequest(session.user_id, friend_user_id);
  } catch (error) {
    console.log(error.message);
    await setTimeout(2000);
  }

  menu = await manageFriendshipsMenu(session);
}
