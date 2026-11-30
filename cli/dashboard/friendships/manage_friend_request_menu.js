import { input, password, select, confirm } from "@inquirer/prompts";
import { getUserId } from "../../../db/queries/users.js";
import { acceptFriendRequest, rejectFriendRequest } from "../../../db/queries/friend_states.js";
import { setTimeout } from "node:timers/promises";
import { manageFriendshipsMenu } from "./manage_friendships_menu.js";

export async function manageFriendRequestMenu(session) {
  const friend_display_name = await input({
    message: "Display Name:",
  });
  const type = await input({
    message: "(accept/decline):",
  });

  try {
    const friend_user_id = await getUserId(friend_display_name);

    if (type === "accept") {
      await acceptFriendRequest(session.user_id, friend_user_id);
    } else if (type === "decline") {
      await rejectFriendRequest(session.user_id, friend_user_id);
    } else {
      throw new Error("Must accept or decline request");
    }
  } catch (error) {
    console.log(error.message);
    await setTimeout(2000);
  }

  let menu = await manageFriendshipsMenu(session);
}
