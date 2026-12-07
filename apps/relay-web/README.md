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
clear private records and local package previews. Requests have a ten-second
deadline, and newer filters or selections cancel superseded requests.

The title filter and Load more control use server pagination. Full records load
only on selection and are cached by user, record ID, and revision; evidence
selection changes stay local to that cached revision.

The Open synthetic demo button loads labelled fixture data on purpose. API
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

The development server mounts `/packages/movement/` from the local package. The
static build copies browser dependencies into the same URL layout and omits the
Node development entrypoint, with no bundler or external CDN. Movement editing
uses the canonical Motif parser; the editor rejects Laban imports, while its
pedagogical Laban projection keeps conversion warnings. Authoring state stays in
memory, and JSON import/export is manual.

## Movement to handoff

Movement, Evidence, and Handoff share the selected WorkRecord.

Movement:

- supports canonical Motif editing, time anchors, reorder, undo/redo, and manual
  JSON import/export;
- previews reference media locally or fetches it from an authorized record; the
  preview control never uploads a local video;
- leaves the original standalone workbench available for its other workflows.

Use in handoff:

- asks for explicit represented subjects;
- stores an immutable JSON version through the existing media API, registers its
  evidence, and attaches an MvEI track;
- uses hash-derived identifiers, so an unchanged document can resume after a
  partial failure;
- opens the latest movement notation reference on record selection when hosted
  by the configured API; external references stay in the record and can be
  imported manually;
- keeps drafts in memory and clears them on sign out.

Handoff:

- evaluates every stored artifact against an exact purpose and destination;
- ignores unsaved movement changes and local package selections, so they do not
  change that export;
- lets faculty/admin members record a permission obtained elsewhere; this interface
  does not collect or verify consent;
- downloads the API's RO-Crate metadata file on a successful evidence export; it
  does not bundle media or deliver to the destination.

Use `?demo=1` for the isolated synthetic studio example. Its generated rehearsal
still is artwork, not playable footage or participant evidence, and its
attachments, permissions, and metadata are explicitly simulated. Real records
never inherit this example's media, document, or grants.
