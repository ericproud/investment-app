import { select } from "@inquirer/prompts";
import { viewFriendshipsMenu } from "./view_friendships_menu.js";
import { manageFriendRequestMenu } from "./manage_friend_request_menu.js";
import { addFriendMenu } from "./add_friend_menu.js";
import { removeFriendMenu } from "./remove_friend_menu.js";

export async function manageFriendshipsMenu(session) {
  while (true) {
    const menu = await select({
      message: "Manage Friendships:",
      choices: [
        { name: "Go Back", value: "dashboard" },
        { name: "Add Friend", value: "addFriend" },
        { name: "Manage Incoming Friend Request", value: "manageFriendRequest" },
        { name: "Remove Friend", value: "removeFriend" },
        { name: "My Friends", value: "viewFriends" },
      ],
    });
    if (menu === "dashboard") return;
    if (menu === "viewFriends") await viewFriendshipsMenu(session);
    if (menu === "manageFriendRequest") await manageFriendRequestMenu(session);
    if (menu === "addFriend") await addFriendMenu(session);
    if (menu === "removeFriend") await removeFriendMenu(session);
  }
}
