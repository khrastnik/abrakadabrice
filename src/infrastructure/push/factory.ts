import type { AppEnv } from "@/config/env";
import type { FamilyRepo } from "@/modules/families/repo";
import { FakePushClient, type PushClient } from "@/modules/web/push";
import { WebPushClient } from "./web-push-client";

/** V pomnilniškem načinu se obvestila samo zabeležijo. */
export function createPushClient(env: AppEnv, families: FamilyRepo): PushClient {
  if (env.backend === "memory") return new FakePushClient();
  return new WebPushClient(families, env.siteUrl);
}
