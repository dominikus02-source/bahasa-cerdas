// Run against a disposable local PostgreSQL database with the project schema.
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import JumpaHome from "../components/jumpa/JumpaHome";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { createRoom, loadJumpaHome, recordJoinGranted } from "../lib/jumpa/service";
import { JUMPA_TOKEN_TTL_SEC } from "../lib/jumpa/caps";
import { humanIdentities, mediaConnectionLimit } from "../lib/jumpa/capacity";

async function main() {
  const database = new URL(process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || "");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/jumpa_capacity_test");
  const users = await Promise.all([false, true].map(isPremium => {
    const id = randomUUID();
    return db.user.create({ data: { supabaseId: id, email: id + "@example.invalid", fullName: "QA",
      role: "GURU", isPremium, premiumPlan: isPremium ? "PRO" : "FREE", premiumUntil: isPremium ? new Date(Date.now() + 86400000) : null } });
  }));
  process.env.JUMPA_MAX_PARTICIPANTS = "50";
  const snapshots = [];
  for (const enabled of [false, true]) {
    process.env.JUMPA_PREMIUM_50_ENABLED = String(enabled);
    for (const user of users) {
      const home = await loadJumpaHome(user);
      const seats = enabled && user.isPremium ? 50 : 30;
      const minutes = user.isPremium ? 240 : 45;
      assert.deepEqual(home.trialLimits, { maxParticipants: seats, maxDurationMin: minutes });
      // Navigation is not invoked while rendering the real new-room card.
      const card = renderToStaticMarkup(createElement(AppRouterContext.Provider,
        { value: {} as AppRouterInstance }, createElement(JumpaHome, { data: home, displayName: "QA", dashboardHref: "/jumpa" })));
      assert(card.includes("Batas ruang baru"));
      assert(card.includes(seats + " orang"));
      assert(card.includes(minutes + " menit"));
      for (const startsAt of [null, new Date(Date.now() + 86400000)]) {
        const result = await createRoom(user, { kind: "GURU", startsAt });
        assert(result.ok);
        const room = await db.jumpaRoom.findUniqueOrThrow({where: { id: result.room.id }});
        assert.equal(room.maxParticipants, seats);
        assert.equal(room.maxDurationMin, minutes);
        assert.equal(room.scheduledAt?.getTime(), startsAt?.getTime());
        snapshots.push(room);
      }
    }
  }
  for (const original of snapshots) {
    const saved = await db.jumpaRoom.findUniqueOrThrow({where: {id: original.id}});
    assert.equal(saved.maxParticipants, original.maxParticipants);
  }
  for (const seats of [50,100,150]) {
  const template = snapshots[seats / 50 - 1];
  assert(template);
  const room = await db.jumpaRoom.update({ where: { id: template.id }, data: { maxParticipants: seats } });
  const occupants = [room.createdById, ...Array.from({length: seats - 2}, () => randomUUID())];
  const screen = { identity: "screen:" + room.createdById };
  const connectedHumans = async () => humanIdentities([...occupants.map(identity => ({ identity })), screen]);
  const admit = (userId: string) => recordJoinGranted({ room, userId, roomRole: "MEMBER", accessVia: "GROUP_MEMBER", connectedHumans });
  const attendee = randomUUID();
  const replacement = randomUUID();
  await admit(attendee);
  await assert.rejects(admit(replacement), /ROOM_FULL/); // pending token, no connection yet
  occupants.push(attendee);
  assert.equal((await connectedHumans()).length, seats);
  console.log("Screen headroom", seats, mediaConnectionLimit(seats) - occupants.length);
  const allTracks = occupants.flatMap(identity => [{ identity }, { identity: "screen:" + identity }]);
  assert.deepEqual(humanIdentities(allTracks), occupants);
  // Simulasi hanya pada fixture. Dokumentasikan selisih kebijakan media aktual.
  const simulatedMediaSlots = 2 * seats;
  assert.equal(allTracks.length, simulatedMediaSlots);
  assert.equal(allTracks.length - mediaConnectionLimit(seats), seats === 50 ? 0 : seats);
  console.log("QA only: concurrent screen identities, missing media slots", seats, allTracks.length - mediaConnectionLimit(seats));
  assert.equal(mediaConnectionLimit(30), 30);
  await admit(attendee); // reconnect with Android screen already present
  occupants.pop();
  await assert.rejects(admit(replacement), /ROOM_FULL/); // previously issued token still usable
  const expire = (userId: string) => db.jumpaParticipant.update({
    where: { roomId_userId: { roomId: room.id, userId } },
    data: { lastTokenAt: new Date(Date.now() - (JUMPA_TOKEN_TTL_SEC + 1) * 1000) },
  });
  await expire(attendee);
  await admit(replacement); // seat released after token expires
  await expire(replacement); // replacement took a token but never joined
  const race = await Promise.allSettled([admit(randomUUID()), admit(randomUUID())]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  assert(race.some(r => r.status === "rejected" && r.reason.message === "ROOM_FULL"));
  console.log("PASS database admission", seats);
  }
  console.log("PASS home limits, instant and scheduled snapshots, duration, replacement, pending tokens, reconnect and last-seat race");
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
