import { NextResponse } from "next/server";
import { z } from "zod";
import type { Parent } from "@/modules/families/types";
import { welcomePush } from "@/modules/web/copy";
import { pushToDevices } from "@/modules/web/notify";
import { subscriptionSchema } from "@/modules/web/push";
import * as web from "@/modules/web/service";
import type { PushReport } from "@/modules/web/types";
import { MissingServiceKeyError, getSystemCtx } from "@/server/system";
import { clearWebParent, getWebParentId, setWebParent, webKey } from "@/server/web-session";

export const dynamic = "force-dynamic";

const id = z.string().min(1).max(64);
const name = z.string().max(60);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("state") }),
  z.object({ action: z.literal("begin"), worldId: id.nullish() }),
  z.object({ action: z.literal("play"), childId: id, episodeId: id }),
  z.object({ action: z.literal("world"), childId: id, worldId: id }),
  z.object({ action: z.literal("name"), childId: id, name }),
  z.object({ action: z.literal("addChild"), name }),
  z.object({ action: z.literal("time"), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
  z.object({ action: z.literal("pause"), days: z.number().int().min(0).max(30).nullable() }),
  z.object({
    action: z.literal("subscribe"),
    subscription: subscriptionSchema,
    // Obisk ali zamenjava v ozadju: samo osveži zapis, brez potrditvenega obvestila
    silent: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("pushProblem"),
    step: z.enum(["sw", "subscribe", "server"]),
    name: z.string().max(60),
    message: z.string().max(300),
  }),
  z.object({ action: z.literal("unsubscribe"), endpoint: z.string().max(2000) }),
  z.object({ action: z.literal("feedback"), text: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("delete") }),
]);

/** Spletna aplikacija /app: eno dejanje starša, odgovor je novo stanje. */
export async function POST(request: Request) {
  try {
    const body = Body.parse(await request.json());
    const ctx = await getSystemCtx();
    const deps = { ...ctx.deps, repo: web.readOnce(ctx.repo) };
    let parent: Parent | null = await web.getWebParent(deps, await getWebParentId());

    if (!parent && body.action === "begin") parent = await web.beginWeb(deps, body.worldId);
    if (!parent)
      return NextResponse.json({ error: "Osveži stran in začni znova." }, { status: 401 });

    let token: string | undefined;
    let push: PushReport | undefined;
    switch (body.action) {
      case "play":
        token = await web.playWeb(deps, parent, body);
        break;
      case "world":
        await web.setWorld(deps, parent, body.childId, body.worldId);
        break;
      case "name":
        await web.setName(deps, parent, body.childId, body.name);
        break;
      case "addChild":
        await web.addWebChild(deps, parent, body.name);
        break;
      case "time":
        await web.setTime(deps, parent, body.time);
        break;
      case "pause":
        await web.setPause(deps, parent, body.days);
        break;
      case "subscribe": {
        const { created, row } = await web.subscribeWeb(deps, parent, body.subscription);
        push = created ? "new" : "known";
        if (!body.silent) {
          // Potrditev, da obvestila res pridejo; izid pove staršu.
          const s = await web.getWebState(deps, parent, "");
          const r = await pushToDevices(
            { ...deps, push: ctx.push },
            [row],
            welcomePush(s.nextNotice, s.time),
          );
          push = r.delivered ? "sent" : r.error ? "failed" : "gone";
          if (r.error) console.error("api/web: potrditveno obvestilo", r.error);
        }
        break;
      }
      case "pushProblem":
        // Vklop pade v brskalniku, zato je to edina sled; brez podatkov o staršu.
        console.error(
          "api/web: vklop obvestil ni uspel",
          JSON.stringify([
            body.step,
            body.name,
            body.message,
            request.headers.get("user-agent")?.slice(0, 200),
          ]),
        );
        break;
      case "unsubscribe":
        await web.unsubscribeWeb(deps, parent, body.endpoint);
        break;
      case "feedback":
        await web.saveWebFeedback(deps, parent, body.text);
        break;
      case "delete":
        await web.deleteWebParent(deps, parent);
        await clearWebParent();
        return NextResponse.json({ state: null });
    }
    await setWebParent(parent.id);
    return NextResponse.json({
      state: await web.getWebState(deps, parent, webKey(parent.id)),
      token,
      push,
    });
  } catch (e) {
    if (e instanceof web.WebError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return NextResponse.json({ error: "Tega nismo razumeli. Poskusi znova." }, { status: 400 });
    if (!(e instanceof MissingServiceKeyError)) console.error("api/web", e);
    return NextResponse.json(
      { error: "Nekaj je šlo narobe. Poskusi znova čez trenutek." },
      { status: 503 },
    );
  }
}
