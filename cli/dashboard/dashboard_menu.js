import { select } from "@inquirer/prompts";
import { manageFriendshipsMenu } from "./friendships/manage_friendships_menu.js";

export async function dashboardMenu(session) {
  console.log("Dashboard - " + session.display_name);
  const menu = await select({
    message: "Select an option:",
    choices: [
      { name: "Log Out", value: "home" },
      { name: "Manage Friendships", value: "manageFriendships" },
    ],
  });
  if (menu === "home") return "home";
  try {
    await manageFriendshipsMenu(session);
  } catch (error) {
    if (error.name === 'ExitPromptError') throw error;
    console.error(error.message);
  }
  return "dashboard";
}
