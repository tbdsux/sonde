import { createChannel } from "./create-channel";
import { deleteChannel } from "./delete-channel";
import { getChannel } from "./get-channel";
import { listChannels } from "./list-channels";
import { testChannel } from "./test-channel";
import { updateChannel } from "./update-channel";

export const alertsRouter = {
  listChannels,
  getChannel,
  createChannel,
  updateChannel,
  deleteChannel,
  testChannel,
};
