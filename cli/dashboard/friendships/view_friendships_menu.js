import { input, password, select, confirm } from "@inquirer/prompts";
import { getFriends, getPendingFriends, getIncomingFriends } from "../../../db/queries/friend_states.js";
import { getDisplayName } from "../../../db/queries/users.js";
import { manageFriendshipsMenu } from "./manage_friendships_menu.js";

export async function viewFriendshipsMenu(session) {
  console.clear();
  console.log("My Friendships");

  console.log("My Current Friends:");

  const currentFriendships = await getFriends(session.user_id);

  for (let friendship of currentFriendships) {
    let friend_user_id;

    if (Number(friendship.low_user_id) !== session.user_id) {
      friend_user_id = Number(friendship.low_user_id);
    } else {
      friend_user_id = Number(friendship.high_user_id);
    }

    let friend_display_name = await getDisplayName(friend_user_id);
    console.log(`    ${friend_display_name}`);
  }

  console.log("My Pending Friend Requests:");

  const pendingFriendships = await getPendingFriends(session.user_id);

  for (let pendingFriendship of pendingFriendships) {
    let friend_user_id;

    if (Number(pendingFriendship.low_user_id) !== session.user_id) {
      friend_user_id = Number(pendingFriendship.low_user_id);
    } else {
      friend_user_id = Number(pendingFriendship.high_user_id);
    }

    let friend_display_name = await getDisplayName(friend_user_id);
    console.log(`    ${friend_display_name}`);
  }

  console.log("My Incoming Friend Requests:");

  const incomingFriendships = await getIncomingFriends(session.user_id);

  for (let incomingFriendship of incomingFriendships) {
    let friend_user_id;

    if (Number(incomingFriendship.low_user_id) !== session.user_id) {
      friend_user_id = Number(incomingFriendship.low_user_id);
    } else {
      friend_user_id = Number(incomingFriendship.high_user_id);
    }

    let friend_display_name = await getDisplayName(friend_user_id);
    console.log(`    ${friend_display_name}`);
  }

  let menu = await select({
    message: "Select an option:",
    choices: [{ name: "Go Back", value: "manageFriendships" }],
  });
  if (menu === "manageFriendships") {
    menu = await manageFriendshipsMenu(session);
  }
}
