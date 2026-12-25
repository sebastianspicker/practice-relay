/** Record rules at the HTTP boundary: evidence subjects, membership, versions, and export formats. */
import assert from "node:assert/strict";
import type { ServerResponse } from "node:http";
import { test } from "node:test";
import { createMemoryRecordStore } from "@practice-relay/record-store";
import { addMember, createEmptyRecord } from "@practice-relay/work-record";
import { handleRequestWithRuntime } from "./router.ts";
import { createApiRuntime } from "./runtime.ts";
import { mockReq, mockRes } from "./test-support/http-mocks.ts";

async function setup(members: Array<[string, "student" | "faculty" | "admin"]>) {
  const recordStore = createMemoryRecordStore();
  await recordStore.create(members.reduce((record, [userId, role]) => addMember(record, { userId, role }), createEmptyRecord("r", "Rules")));
  const runtime = createApiRuntime({ recordStore });
  const as = async (user: string, password: string) => {
    const session = await runtime.auth.login(user, password);
    assert.ok(session, user);
    return async (method: string, url: string, body?: unknown) => {
      const res = mockRes();
      await handleRequestWithRuntime(runtime, mockReq(url, method, body, { authorization: `Bearer ${session.token}` }), res as unknown as ServerResponse);
      return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : undefined };
    };
  };
  return { as, record: async () => (await recordStore.get("r"))! };
}

test("evidence must name at least one represented subject", async () => {
  const { as, record } = await setup([["teacher-1", "faculty"]]);
  const teacher = await as("teacher-1", "teach");
  for (const representedSubjectIds of [undefined, []]) {
    assert.equal((await teacher("POST", "/work-records/r/artifacts", { id: "a", name: "A", representedSubjectIds })).status, 400);
  }
  assert.equal((await record()).artifacts.length, 0);
});

test("an inviting student cannot change the role of an existing member", async () => {
  const { as, record } = await setup([["student-1", "student"], ["teacher-1", "faculty"]]);
  const student = await as("student-1", "learn");
  assert.equal((await student("POST", "/work-records/r/members", { userId: "student-1", role: "faculty" })).status, 403);
  assert.deepEqual((await record()).members, [{ userId: "student-1", role: "student" }, { userId: "teacher-1", role: "faculty" }]);
});

test("the last faculty member cannot be demoted through the add-member route", async () => {
  const { as, record } = await setup([["teacher-1", "faculty"]]);
  const teacher = await as("teacher-1", "teach");
  assert.equal((await teacher("POST", "/work-records/r/members", { userId: "teacher-1", role: "student" })).status, 400);
  assert.equal((await record()).members[0]!.role, "faculty");
});

test("faculty may resend a member list that already contains an admin, but not add one", async () => {
  const kept = [{ userId: "teacher-1", role: "faculty" }, { userId: "ops-1", role: "admin" }];
  const withAdmin = await setup([["teacher-1", "faculty"], ["ops-1", "admin"]]);
  assert.equal((await (await withAdmin.as("teacher-1", "teach"))("PATCH", "/work-records/r", { members: kept })).status, 200);
  const without = await setup([["teacher-1", "faculty"]]);
  assert.equal((await (await without.as("teacher-1", "teach"))("PATCH", "/work-records/r", { members: kept })).status, 403);
});

test("a version name is submitted once and an unknown export format is refused", async () => {
  const { as, record } = await setup([["student-1", "student"], ["teacher-1", "faculty"]]);
  const student = await as("student-1", "learn");
  assert.equal((await student("POST", "/work-records/r/submit", { name: "v1" })).status, 200);
  assert.equal((await student("POST", "/work-records/r/submit", { name: "v1" })).status, 409);
  assert.equal((await record()).versions.length, 1);
  const teacher = await as("teacher-1", "teach");
  assert.equal((await teacher("POST", "/work-records/r/export", { format: "tar" })).status, 400);
});

test("re-adding a take without a label keeps its label", async () => {
  const { as, record } = await setup([["teacher-1", "faculty"]]);
  const teacher = await as("teacher-1", "teach");
  await teacher("POST", "/work-records/r/takes", { id: "t", label: "Studio" });
  assert.equal((await teacher("POST", "/work-records/r/takes", { id: "t" })).status, 200);
  assert.equal((await record()).takes[0]!.label, "Studio");
});

test("an admin removed while a member update is being sent does not come back", async () => {
  const recordStore = createMemoryRecordStore();
  await recordStore.create(addMember(addMember(createEmptyRecord("r", "Rules"), { userId: "teacher-1", role: "faculty" }), { userId: "ops-1", role: "admin" }));
  let removed = false;
  const runtime = createApiRuntime({
    recordStore: {
      ...recordStore,
      async mutate(id, transition, ...rest) {
        if (!removed) {
          removed = true;
          await recordStore.mutate(id, (record) => ({ ...record, members: record.members.filter((member) => member.userId !== "ops-1") }));
        }
        return recordStore.mutate(id, transition, ...rest);
      },
    },
  });
  const session = await runtime.auth.login("teacher-1", "teach");
  assert.ok(session);
  const res = mockRes();
  const members = [{ userId: "teacher-1", role: "faculty" }, { userId: "ops-1", role: "admin" }];
  await handleRequestWithRuntime(runtime, mockReq("/work-records/r", "PATCH", { members }, { authorization: `Bearer ${session.token}` }), res as unknown as ServerResponse);
  assert.ok(removed);
  assert.equal(res.statusCode, 403);
  assert.deepEqual((await recordStore.get("r"))!.members, [{ userId: "teacher-1", role: "faculty" }]);
});
