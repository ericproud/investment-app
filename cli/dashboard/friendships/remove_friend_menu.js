import { input, password, select, confirm } from "@inquirer/prompts";
import { getUserId } from "../../../db/queries/users.js";
import { sendFriendRequest } from "../../../db/queries/friend_states.js";
import { setTimeout } from "node:timers/promises";
import { manageFriendshipsMenu } from "./manage_friendships_menu.js";

export async function removeFriendMenu(session) {
  const friend_display_name = await input({
    message: "Display Name:",
  });

  try {
    const friend_user_id = await getUserId(friend_display_name);

    await removeFriendship(session.user_id, friend_user_id);
  } catch (error) {
    console.log(error.message);
    await setTimeout(2000);
  }

  let menu = await manageFriendshipsMenu(session);
}
