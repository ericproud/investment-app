import { select } from "@inquirer/prompts";
import { loginMenu } from "./auth/login_menu.js";
import { signUpMenu } from "./auth/sign_up_menu.js";
import { dashboardMenu } from "./dashboard/dashboard_menu.js";

export async function app(menus = { home: homeMenu, login: loginMenu, signUp: signUpMenu, dashboard: dashboardMenu }) {
  let menu = "home";
  const session = { user_id: null, display_name: "" };

  while (menu !== "exit") {
    switch (menu) {
      case "home":
        session.user_id = null;
        session.display_name = "";
        menu = await menus.home();
        break;
      case "login":
        menu = await menus.login(session);
        break;
      case "signUp":
        menu = await menus.signUp(session);
        break;
      case "dashboard":
        menu = session.user_id === null ? "home" : await menus.dashboard(session);
        break;
      default:
        throw new Error("Invalid menu");
    }
  }
}

async function homeMenu() {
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
