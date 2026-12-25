/** End-to-end LTI launch, token, and score rules through the real router with the mock platform. */
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import type { ServerResponse } from "node:http";
import { test } from "node:test";
import { buildLtiResourceLinkLaunch, signHs256Jwt } from "@practice-relay/lti";
import { createMemoryRecordStore } from "@practice-relay/record-store";
import { addMember, createEmptyRecord } from "@practice-relay/work-record";
import { LTI_LOGINS_PER_SOURCE, sourceNetwork } from "./request-source.ts";
import { handleRequestWithRuntime } from "./router.ts";
import { createApiRuntime, type ApiRuntime } from "./runtime.ts";
import { mockReq, mockRes } from "./test-support/http-mocks.ts";

const registration = {
  iss: "https://practice-relay.local/mock-platform",
  target_link_uri: "http://localhost:8787/lti/launch",
  client_id: "practice-relay-tool",
  lti_deployment_id: "practice-relay-lab-deploy-1",
  login_hint: "faculty-ada",
};
const score = { id: "r1", title: "Duet", tracks: [{ id: "v", type: "video" }], takes: [], takeIds: [], preferredTakeId: null, consentRequired: false };
const TARGET_CLAIM = "https://purl.imsglobal.org/spec/lti/claim/target_link_uri";
const CUSTOM_CLAIM = "https://purl.imsglobal.org/spec/lti/claim/custom";

function ltiRuntime(overrides: Partial<ApiRuntime> = {}): ApiRuntime {
  return createApiRuntime({ recordStore: createMemoryRecordStore(), labRsaKeys: null, ...overrides });
}

async function send(runtime: ApiRuntime, method: string, url: string, options: { body?: unknown; headers?: Record<string, string>; from?: string } = {}) {
  const req = mockReq(url, method, options.body, options.headers);
  (req as unknown as { socket: object }).socket = { remoteAddress: options.from ?? "127.0.0.1" };
  const res = mockRes();
  await handleRequestWithRuntime(runtime, req, res as unknown as ServerResponse);
  return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : undefined };
}

const loginUrl = (changes: Record<string, string> = {}) => `/lti/login?${new URLSearchParams({ ...registration, ...changes })}`;

async function login(runtime: ApiRuntime, from?: string): Promise<{ state: string; nonce: string }> {
  const response = await send(runtime, "GET", loginUrl(), { from });
  assert.equal(response.status, 200);
  return response.json.authorizationRedirect.params;
}

/** Sign a platform launch, optionally with changed claims. */
function launchToken(runtime: ApiRuntime, nonce: string, change: (claims: Record<string, any>) => void = () => undefined): string {
  const { claims } = buildLtiResourceLinkLaunch(score, { nonce, secret: runtime.opsSecrets.ltiSecret });
  const changed = structuredClone(claims) as Record<string, any>;
  change(changed);
  return signHs256Jwt(changed, runtime.opsSecrets.ltiSecret);
}

const launch = (runtime: ApiRuntime, state: unknown, token: string) => send(runtime, "POST", "/lti/launch", { body: { state, id_token: token } });

test("a registered launch succeeds once and its state cannot be replayed", async () => {
  const runtime = ltiRuntime();
  const { state, nonce } = await login(runtime);
  const token = launchToken(runtime, nonce);
  const accepted = await launch(runtime, state, token);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json.assignment.kind, "practice-relay-multi-asset-assignment");
  assert.equal((await launch(runtime, state, token)).status, 400);
});

test("a wrong nonce is rejected and still consumes the state", async () => {
  const runtime = ltiRuntime();
  const { state, nonce } = await login(runtime);
  assert.equal((await launch(runtime, state, launchToken(runtime, "other"))).status, 400);
  assert.equal((await launch(runtime, state, launchToken(runtime, nonce))).status, 400);
});

test("RSA mode rejects a token signed with the shared secret", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const runtime = ltiRuntime({ labRsaKeys: { privateKeyPem: privateKey, publicKeyPem: publicKey, kid: "k" } });
  const { state, nonce } = await login(runtime);
  assert.equal((await launch(runtime, state, launchToken(runtime, nonce))).status, 400);
});

test("launch rejects foreign targets and invalid assignments", async () => {
  const runtime = ltiRuntime();
  const cases: Array<[RegExp, (claims: Record<string, any>) => void]> = [
    [/target_link_uri/, (claims) => { claims[TARGET_CLAIM] = "https://other.example/x"; }],
    [/invalid assignment/, (claims) => { claims[CUSTOM_CLAIM] = { practice_relay_assignment: '{"singleVideoUrl":"https://v.example/x.mp4"}' }; }],
    [/invalid assignment/, (claims) => { delete claims[CUSTOM_CLAIM]; }],
  ];
  for (const [detail, change] of cases) {
    const { state, nonce } = await login(runtime);
    const response = await launch(runtime, state, launchToken(runtime, nonce, change));
    assert.equal(response.status, 400);
    assert.match(response.json.detail, detail);
  }
});

test("login initiation accepts only the registered deployment", async () => {
  const response = await send(ltiRuntime(), "GET", loginUrl({ lti_deployment_id: "never-registered" }));
  assert.equal(response.status, 400);
  assert.match(response.json.detail, /lti_deployment_id/);
});

test("malformed launch state is a client error", async () => {
  const runtime = ltiRuntime();
  for (const state of ["x".repeat(5000), "a\u0001b", 7, undefined]) {
    assert.equal((await launch(runtime, state, "t")).status, 400);
  }
});

test("one source cannot exhaust launches for another", async () => {
  const runtime = ltiRuntime();
  const pending = await login(runtime, "10.0.0.2");
  for (let index = 0; index < LTI_LOGINS_PER_SOURCE; index += 1) await login(runtime, "10.0.0.1");
  assert.equal((await send(runtime, "GET", loginUrl(), { from: "10.0.0.1" })).status, 429);
  assert.equal((await launch(runtime, pending.state, launchToken(runtime, pending.nonce))).status, 200);
});

test("addresses of one IPv6 network share a budget", async () => {
  assert.equal(sourceNetwork("2001:db8:1:2:aaaa::1"), sourceNetwork("2001:0db8:1:2::ffff"));
  assert.notEqual(sourceNetwork("2001:db8:1:2::1"), sourceNetwork("2001:db8:1:3::1"));
  assert.equal(sourceNetwork("::1"), "0:0:0:0::/64");
  assert.equal(sourceNetwork("fe80::1%en0"), "fe80:0:0:0::/64");
  assert.equal(sourceNetwork("::ffff:10.0.0.1"), "10.0.0.1");
  assert.equal(sourceNetwork("unknown"), "unknown");
});

test("one account cannot exhaust launches through a record", async () => {
  const recordStore = createMemoryRecordStore();
  await recordStore.create({ ...addMember(createEmptyRecord("r1", "Duet"), { userId: "teacher-1", role: "faculty" }), tracks: [{ id: "v", type: "video" }] });
  const runtime = ltiRuntime({ recordStore });
  const session = await runtime.auth.login("teacher-1", "teach");
  assert.ok(session);
  const start = () => send(runtime, "POST", "/work-records/r1/lti", { headers: { authorization: `Bearer ${session.token}` }, body: {} });
  for (let index = 0; index < LTI_LOGINS_PER_SOURCE; index += 1) assert.equal((await start()).status, 200);
  assert.equal((await start()).status, 429);
  await login(runtime);
});

test("service tokens need the client, its secret, and the score scope", async () => {
  const runtime = ltiRuntime();
  const good = { grant_type: "client_credentials", client_id: registration.client_id, client_secret: runtime.opsSecrets.ltiSecret };
  const token = (body: object) => send(runtime, "POST", "/lti/oauth/token", { body });
  assert.equal((await token({ ...good, client_id: "other" })).status, 401);
  assert.equal((await token({ ...good, client_secret: "wrong" })).status, 401);
  assert.equal((await token({ ...good, scope: "other" })).status, 400);
  const previous = process.env.PRACTICE_RELAY_LTI_CLIENT_SECRET;
  process.env.PRACTICE_RELAY_LTI_CLIENT_SECRET = "";
  try {
    assert.equal((await token({ ...good, client_secret: "" })).status, 401, "an empty setting is not a secret");
  } finally {
    if (previous === undefined) delete process.env.PRACTICE_RELAY_LTI_CLIENT_SECRET;
    else process.env.PRACTICE_RELAY_LTI_CLIENT_SECRET = previous;
  }
  const issued = await token(good);
  assert.equal(issued.status, 200);

  const postScore = (authorization: string, body: object) => send(runtime, "POST", "/lti/ags/scores", { headers: { authorization }, body });
  const grade = { recordId: "r", userId: "u", scoreGiven: 1, scoreMaximum: 2 };
  assert.equal((await postScore(`Bearer ${issued.json.access_token}`, grade)).status, 200);
  assert.equal((await postScore(`Bearer ${issued.json.access_token}`, { ...grade, scoreGiven: null })).status, 400);
  assert.equal((await postScore(`Bearer ${launchToken(runtime, "n")}`, grade)).status, 401);
});
