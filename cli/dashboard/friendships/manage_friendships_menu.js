import { input, password, select, confirm } from "@inquirer/prompts";
import { dashboardMenu } from "../dashboard_menu.js";
import { viewFriendshipsMenu } from "./view_friendships_menu.js";
import { manageFriendRequestMenu } from "./manage_friend_request_menu.js";
import { addFriendMenu } from "./add_friend_menu.js";
import { removeFriendMenu } from "./remove_friend_menu.js";

export async function manageFriendshipsMenu(session) {
  console.clear();
  console.log("Manage Friendships");

  let menu = await select({
    message: "Select an option:",
    choices: [
      { name: "Go Back", value: "dashboard" },
      { name: "Add Friend", value: "addFriend" },
      { name: "Manage Incoming Friend Request", value: "manageFriendRequest" },
      { name: "Remove Friend", value: "removeFriend" },
      { name: "My Friends", value: "viewFriends" },
    ],
  });

  if (menu === "dashboard") {
    menu = await dashboardMenu(session);
  }
  if (menu === "viewFriends") {
    menu = await viewFriendshipsMenu(session);
  }
  if (menu === "manageFriendRequest") {
    menu = await manageFriendRequestMenu(session);
  }
  if (menu === "addFriend") {
    menu = await addFriendMenu(session);
  }
  if (menu === "removeFriend") {
    menu = await removeFriendMenu(session);
  }
}
