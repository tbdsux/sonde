import { canManage } from "@sonde/shared";
import { useRouteContext } from "@tanstack/react-router";

// Whether the signed-in user may change things. Hides controls only: the server enforces roles (adminProcedure).
export function useCanManage() {
  return useRouteContext({ from: "/_authenticated", select: ({ user }) => canManage(user.role) });
}
