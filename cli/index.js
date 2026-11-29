import { input, password, select, confirm } from "@inquirer/prompts";
import { loginMenu } from "./auth/login_menu.js";
import { signUpMenu } from "./auth/sign_up_menu.js";
import { dashboardMenu } from "./dashboard/dashboard_menu.js";

async function app() {
  let menu = "home";

  const session = {
    user_id: "",
    display_name: "",
  };

  while (menu !== "exit") {
    if (menu === "home") {
      menu = await homeMenu();
      if (menu === "login") {
        menu = await loginMenu(session);
      }
      if (menu === "signUp") {
        menu = await signUpMenu(session);
      }
      if (menu === "dashboard") {
        menu = await dashboardMenu(session);
      }
    }
  }
}

async function homeMenu() {
  console.clear();
  console.log("INVESTMENT APP");

  return await select({
    message: "Select an option:",
    choices: [
      { name: "Log In", value: "login" },
      { name: "Sign Up", value: "signUp" },
      { name: "Exit", value: "exit" },
    ],
  });
}

app();
