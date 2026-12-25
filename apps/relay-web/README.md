# Relay web workspace

`@practice-relay/relay-web` is a static browser application that uses the shared
`@practice-relay/movement` browser modules to inspect WorkRecords, evidence,
policy, handoff readiness, and MvEI references.

## Run

From the repository root:

```bash
pnpm --filter @practice-relay/relay-web dev
```

The local server defaults to `http://127.0.0.1:5173`; set
`PRACTICE_RELAY_WEB_PORT` to change the port. The API base is read from
`globalThis.PRACTICE_RELAY_API_BASE` before the application module loads, and
otherwise defaults to `http://localhost:8787`.

The API rejects browser origins it has not been told to trust. Start it with
`PRACTICE_RELAY_ALLOWED_ORIGINS=http://127.0.0.1:5173` (or the workspace's
actual origin), as in the [quick start](../../README.md#quick-start), or sign-in
fails with `403 untrusted Origin header`.

Sign in with a configured user to load authorized record summaries. With the
API started in synthetic mode, use one of the
[synthetic users](../../README.md#synthetic-users). Tokens stay
in memory until expiry, sign out, or page reload, and authentication failures
clear private records and drafts. Requests have a ten-second
deadline, and newer filters or selections cancel superseded requests.

The title search and Load more control use server pagination. Full records load
only on selection and are cached by user, record ID, and revision. A record the
user may no longer open disappears from the list; the session continues.

The "Open demo with invented data" button loads labelled fixture data on purpose. API
failures never switch the workspace into demo mode. `globalThis.PRACTICE_RELAY_STATIC_DEMO`
forces static demonstration mode. Demo actions are simulated and make no API or
service writes.

## Pages

The GitHub Pages workflow stages the application with `node apps/relay-web/scripts/build.mjs`, and publishes
`apps/relay-web/dist`. Staging includes the movement browser modules, schemas,
vocabulary, public corpus fixtures, and the screenshot tour. Relative import-map
URLs work under a GitHub Pages repository subpath. Generated HTML snapshots and
screenshots are review aids, not the deployed application or participant evidence.

## Static build

```bash
pnpm --filter @practice-relay/relay-web build
```

The development server mounts `/packages/movement/` and `/packages/design/` from
the local packages. The
static build copies browser dependencies into the same URL layout and omits the
Node development entrypoint, with no bundler or external CDN. Movement editing
uses the canonical Motif parser; the editor rejects Laban imports, while its
Laban teaching view lists what it leaves out. Authoring state stays in
memory, and JSON import/export is manual.

## Views

A record opens on Handoff. Evidence and Movement show the same record.

Handoff:

- starts from the purpose and recipient pairs already recorded, or two exact text
  fields for another use;
- shows one verdict with one next step, and a table of evidence items by represented
  people and subjects. Below 640 px the same data is grouped by person;
- computes the verdict in the browser with `src/data/permissions.mjs`, which mirrors
  `packages/work-record/src/policy/export-policy.ts`. The API decides again before it
  returns a file, and its answer counts;
- lets faculty and admin members record a decision a person has already made.
  Denied and withdrawn are final for that use and need a confirmation;
- downloads the API's RO-Crate metadata. The file contains neither media nor
  permission records, and nothing is sent to the recipient.

Evidence lists every item, who appears in it, all recorded decisions, members, and
versions. Every handoff contains all evidence in the record.

Movement:

- uses the phrase editor from `@practice-relay/movement/browser/phrase-editor`. Times
  are shown in seconds and stored in milliseconds;
- previews a video from the device without uploading it, or loads one from the record;
- "Add phrase to evidence" stores an immutable JSON version through the media API,
  registers it as evidence for the selected people, and attaches an MvEI track.
  Identifiers come from the content hash, so an unchanged phrase can resume after a
  partial failure;
- opens the newest stored phrase when the configured API hosts it. Drafts stay in
  memory and are cleared on sign out.

Use `?demo=1` for the demo. Its people, records, permissions, and files are invented,
and real records never inherit them.
