import { input, password } from "@inquirer/prompts";
import { login, getDisplayName } from "../../db/queries/users.js";
import { setTimeout } from "node:timers/promises";

export async function loginMenu(session) {
  console.clear();
  const email = await input({
    message: "Email:",
  });

  const pass = await password({
    message: "Password:",
    mask: "*",
  });

  try {
    const user_id = await login(email, "", pass);

    session.user_id = Number(user_id);
    session.display_name = await getDisplayName(user_id);

    return "dashboard";
  } catch (error) {
    console.log(error.message);
    await setTimeout(2000);
    return "home";
  }
}
