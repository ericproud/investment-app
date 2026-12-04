import { input, password, select, confirm } from "@inquirer/prompts";
import { getUserId } from "../../../db/queries/users.js";
import { acceptFriendRequest, rejectFriendRequest } from "../../../db/queries/friend_states.js";
import { setTimeout } from "node:timers/promises";
import { leave } from "../menu_helpers.js";

export async function manageFriendRequestMenu(session) {
  const type = await input({
    message: "(accept/decline/leave) friend request:",
  });

  if (type === "accept" || type === "decline") {
    const friend_display_name = await input({
      message: "Display Name:",
    });

    try {
      const friend_user_id = await getUserId(friend_display_name);

      if (type === "accept") {
        await acceptFriendRequest(session.user_id, friend_user_id);
      } else if (type === "decline") {
        await rejectFriendRequest(session.user_id, friend_user_id);
      } else if (type === "leave") {
      } else {
        throw new Error("Must accept or decline request");
      }
    } catch (error) {
      console.log(error.message);
    }
  }
  await leave();
}
