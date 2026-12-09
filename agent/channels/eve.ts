import { localDev } from "eve/channels/auth";
import { eveChannel } from "eve/channels/eve";

// The session API is for chatting with the agent under `eve dev` only.
// localDev() rejects every production request, so the deployed project
// exposes nothing but the read-only MCP tools.
export default eveChannel({
  auth: [localDev()],
});
