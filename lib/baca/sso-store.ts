import { standaloneSecurityCommand } from "../redis-standalone";
import type { BacaStore } from "./sso-core";
export const bacaRedisStore: BacaStore = {
  async put(key, value, ttl) {
    return await standaloneSecurityCommand("SET", key, value, "EX", String(ttl), "NX") === "OK";
  },
  async take(key) {
    const v = await standaloneSecurityCommand("GETDEL", key);
    if (v !== null && typeof v !== "string") throw new Error("Invalid store reply");
    return v;
  },
  async get(key) {
    const v = await standaloneSecurityCommand("GET", key);
    if (v !== null && typeof v !== "string") throw new Error("Invalid store reply");
    return v;
  },
  async del(key) {
    const v = await standaloneSecurityCommand("DEL", key);
    if (typeof v !== "number") throw new Error("Invalid store reply");
  },
};
