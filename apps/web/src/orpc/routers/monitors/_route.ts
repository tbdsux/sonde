import { create } from "./create";
import { remove } from "./delete";
import { get } from "./get";
import { list } from "./list";
import { setBadge } from "./set-badge";
import { togglePause } from "./toggle-pause";
import { triggerCheck } from "./trigger-check";
import { update } from "./update";

export const monitorsRouter = {
  list,
  get,
  create,
  update,
  delete: remove,
  togglePause,
  triggerCheck,
  setBadge,
};
