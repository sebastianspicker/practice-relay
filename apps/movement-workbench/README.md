# MvEI Workbench

`@practice-relay/movement-workbench` is the local browser authoring surface for
MvEI Motif phrases. It consumes the canonical
schemas, vocabulary, corpus, and glyph contracts from
`@practice-relay/movement`.

## Run

From the repository root:

```bash
pnpm --filter @practice-relay/movement-workbench dev
```

The command regenerates `src/index.html` from the shared demo Motif, then serves
the application on `http://127.0.0.1:5175`. Set `MVEI_WORKBENCH_PORT` to change
the port. The server mounts the repository's movement package so browser imports
resolve to the same contracts the packages use.

Workbench sessions are local application state. There is no
hosted collaboration service, hardware capture pipeline, or full professional
Labanotation environment.

Read [MvEI architecture](../../docs/movement/architecture.md) before changing
document or vocabulary behavior.

The page is a thin shell around the phrase editor in
`@practice-relay/movement/browser/phrase-editor`, which Practice Relay uses too. The
initial document is validated and embedded as escaped, nonexecuting JSON. Editing and
saving keep its title, item order, time anchors, annotation links, and music timeline.

One copy can be saved in the browser. The page asks before it replaces unsaved changes
or a different saved phrase, and warns before closing with unsaved changes. Phrase
files can be opened and downloaded.

The Laban teaching view is a read-only, simplified table of the active phrase and
lists what it leaves out. It is not a lossless notation conversion.
