import { acknowledge } from "./acknowledge";
import { get } from "./get";
import { list } from "./list";

export const incidentsRouter = {
  list,
  get,
  acknowledge,
};
