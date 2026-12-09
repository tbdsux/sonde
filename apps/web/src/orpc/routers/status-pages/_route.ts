import { create } from "./create";
import { remove } from "./delete";
import { get } from "./get";
import { list } from "./list";
import { preview } from "./preview";
import { update } from "./update";
import { view } from "./view";

export const statusPagesRouter = {
  list,
  get,
  create,
  update,
  delete: remove,
  view,
  preview,
};
