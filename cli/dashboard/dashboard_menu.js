import { input, password, select, confirm } from "@inquirer/prompts";

export async function dashboardMenu(session) {
  console.clear();
  console.log("INVESTMENT APP");

  return await select({
    message: "Select an option:",
    choices: [{ name: "Exit", value: "exit" }],
  });
}
