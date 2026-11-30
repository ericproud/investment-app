import { input, password } from "@inquirer/prompts";
import { login } from "../../db/queries/users.js";
import { setTimeout } from "node:timers/promises";

export async function loginMenu(session) {
  const email = await input({
    message: "Email:",
  });

  const pass = await password({
    message: "Password:",
    mask: "*",
  });

  try {
    const user_id = await login(email, "", pass);

    session.user_id = user_id;

    return "dashboard";
  } catch (error) {
    console.log(error.message);
    await setTimeout(2000);
    return "login";
  }
}
