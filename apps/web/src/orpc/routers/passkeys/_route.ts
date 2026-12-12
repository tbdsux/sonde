import { remove } from "./delete";
import { list } from "./list";
import { register } from "./register";
import { registerOptions } from "./register-options";

export const passkeysRouter = {
  list,
  registerOptions,
  register,
  delete: remove,
};
