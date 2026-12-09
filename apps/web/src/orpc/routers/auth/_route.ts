import { login } from "./login";
import { logout } from "./logout";
import { me } from "./me";
import { setupAdmin } from "./setup-admin";

export const authRouter = {
  login,
  logout,
  me,
  setupAdmin,
};
