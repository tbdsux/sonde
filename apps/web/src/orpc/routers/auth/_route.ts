import { login } from "./login";
import { logout } from "./logout";
import { me } from "./me";
import { passkeyLogin } from "./passkey-login";
import { passkeyLoginOptions } from "./passkey-login-options";
import { setupAdmin } from "./setup-admin";

export const authRouter = {
  login,
  logout,
  me,
  passkeyLoginOptions,
  passkeyLogin,
  setupAdmin,
};
