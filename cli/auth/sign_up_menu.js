import { input, password } from "@inquirer/prompts";
import { signUp } from "../../db/queries/users.js";
import { setTimeout } from "node:timers/promises";

export async function signUpMenu() {
  console.clear();
  const email = await input({
    message: "Email:",
  });

  const display_name = await input({
    message: "Username:",
  });

  const pass = await password({
    message: "Password:",
    mask: "*",
  });

  try {
    await signUp(email, pass, display_name);

    return "login";
  } catch (error) {
    console.log(error.message);
    await setTimeout(2000);
    return "home";
  }
}
