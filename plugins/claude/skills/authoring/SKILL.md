---
name: authoring
description: >
  Use when the user writes blocks or packs for PhiWebs or PWFabric, or the
  folder holds a pack (pwpack.json with atoms/): create a block or pack, fill
  its manifest, check and pack it into a .pwpack, or try it in an app on disk.
---

# Authoring blocks and packs

A **pack** is a folder of reusable atoms (blocks, capabilities, patterns,
themes) that apps stand on. The `pwf` server writes, checks and packs it on
disk. To try a block in an app, see the `local` skill; packs you are licensed
for are installed with `pwf add @pwpack/<handle>/<name>` (also the `local`
skill).

## 0. Ask Guide first

Before writing a block, look at how the licensed packs already solve it:
`guide_block {need}` for candidates, `guide_block {id}` for one block in full
(its props, what it composes with, what not to do), `guide_search {query}` for
anything wider. Reuse a licensed block when one fits; write a new one only for
what no pack offers. Write the new block's `knowledge` in the same shape Guide
shows. If the `guide` server is not connected, see the `doctor` skill.

## 1. Create and write

```
pwf_create_pack {projectDir, name, requires?}        # requires: e.g. a foundation .pwpack
pwf_add_block   {projectDir, block: "marketing/pricing-table"}
```

The new `pwpack.json` says `"formatVersion": "1.3"` and `"runtime": "5"`:
leave both. A pack made for 4.x (`"runtime": "4"` or an `engines` range) does
not build until it is moved to 5.0: change the code first, then the fields, and
give it a new version.

Each block is `atoms/blocks/<category>/<type>/` with a `component.tsx` and a
`manifest.json`. Then write both files yourself:

- **`manifest.json` → `definition.props`**: every prop the component reads
  (`name`, `jsonSchema`, optional `default`, `required`, `bindable`). A prop
  holding words a visitor reads is `copy: true` and has **no default text**,
  because the app writes every word. Defaults are for settings, such as a
  column count.
- **`manifest.json` → `definition.messages`**: every word the block reads of
  the app's messages (`ui.<block>.<name>`), with `when` and `is`, `unless` or
  `includes` (a list prop holding a value) when it is read only for some
  props. `pwf_validate` asks an app for a word only where it can show, and
  `pwf_describe_block` lists the words for whoever places the block.
- **`bindableFrom`** on a prop the block acts on (an action, an address):
  the roots a binding may read (`["state"]`, or `[]` for the app's words
  only), so data from a source cannot choose what runs. A binding to another
  root is `BLOCK_PROP_BINDING_SOURCE`, an error.
- **`manifest.json` → `knowledge`**: `purpose`, `useCases`, `composesWith`,
  `antiPatterns`. Replace the skeleton's questions with real answers. Tools
  that read `knowledge` and `definition` use them to choose and place the
  block. A block without them installs, but cannot be placed well.
- **`manifest.json` → `definition.origins`** names no `font`: that directive
  is gone and declaring one is a schema error. A block draws in the fonts the
  app's theme gives it; the app ships those as its own WOFF2 files (the
  `local` skill, `pwf font add`).
- **`manifest.json` → `definition.events`**: every event the block emits, named
  `<namespace>:<name>` (`block:click`, `form:submit`). A bare or dotted name
  reaches no behaviour.
- **`component.tsx`** renders from `props` only and imports only what the host
  provides: `react`, `react-dom`, `@pwfabric/runtime`, `@pwfabric/core` and
  `@pwfabric/contracts`. `pwf_validate` does not check this; the build of an
  app that uses the block refuses any other import. Never bundle those.
  Never import `zod` or `@pwfabric/authoring`, which 5.0 removed. Code that blocks share
  goes in `atoms/lib/` or a `_shared-*.tsx` file.

### Block quality laws (WCAG AA on every theme, light and dark)

1. A block that **paints a card background** writes text with
   `var(--pw-color-text-on-card, var(--pw-color-text))`.
2. A block that **paints nothing** uses plain `var(--pw-color-text)`, never
   the on-card chain.
3. **Fixed-dark surfaces** (a code editor, a video placeholder) use a fixed
   light hex text, not theme tokens.
4. Every `<button>` sets an explicit `color`.
5. Reference only tokens that exist. Mix real ones with `color-mix()`.
6. **Data-coloured chips**: `background: color-mix(in srgb, <C> 22%,
   transparent)`, `color: color-mix(in srgb, <C> 45%, var(--pw-color-text))`,
   `font-weight: 600`.
7. **Null tolerance**: a data-bound array prop can arrive as `null`, so guard
   it with `Array.isArray(items) ? items : []`.

## 2. Check and pack

`pwf_validate {projectDir}` after every change. Fix each finding by its code
and path. Before packing, run the **`block-reviewer`** agent: it adds the
checks the validator cannot make (definition completeness, the source rules
above, secrets). Then `pwf_pack {projectDir}` writes
`<name>-<version>.pwpack`. It writes nothing while there are errors.

## 3. Use it

Add the packed file to an app with `pwf add <file.pwpack>` (or the folder),
run `pwf_validate` and `pwf dev` there, and fix what the app shows. The same
version of a pack cannot be reused with different content, so bump `version`
in `pwpack.json` when you change a pack you have already shared with someone.
