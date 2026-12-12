import { changePassword } from "./change-password";
import { listSessions } from "./list-sessions";
import { revokeOtherSessions } from "./revoke-other-sessions";
import { revokeSession } from "./revoke-session";
import { updateProfile } from "./update-profile";

export const accountRouter = {
  updateProfile,
  changePassword,
  listSessions,
  revokeSession,
  revokeOtherSessions,
};
