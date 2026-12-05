import { input, select } from "@inquirer/prompts";
import { getUserId } from "../../../db/queries/users.js";
import { acceptFriendRequest, rejectFriendRequest } from "../../../db/queries/friend_states.js";
import { leave } from "../menu_helpers.js";

export async function manageFriendRequestMenu(session) {
  const action = await select({
    message: "Manage incoming friend request:",
    choices: [
      { name: "Accept", value: "accept" },
      { name: "Decline", value: "decline" },
      { name: "Go Back", value: null },
    ],
  });
  if (action === null) return;
  const name = await input({ message: "Display Name:" });
  try {
    const requester = await getUserId(name.trim());
    const fn = action === "accept" ? acceptFriendRequest : rejectFriendRequest;
    await fn(session.user_id, requester);
  } catch (error) {
    console.log(error.message);
  }
  await leave();
}
