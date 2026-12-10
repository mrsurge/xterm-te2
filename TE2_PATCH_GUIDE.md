# TE2 xterm Patch Guide

## Source Baseline

- Upstream: `https://github.com/xtermjs/xterm.js.git`
- TE2 origin: `https://github.com/mrsurge/xterm-te2.git`
- Baseline commit: `3cdbc77386af12e6812171cc3c525b569d076835`
- Matching upstream packages: `@xterm/xterm@6.1.0-beta.285` and
  `@xterm/addon-webgl@0.20.0-beta.284`
- TE2 branch: `te2-xterm-6.1-rebase`

This branch upgrades the browser renderer pair only. It does not publish
TE2 assets or change the headless worker or serialize addon.

## Android IME Patch

The Android-only browser input path lives in
`src/browser/input/AndroidInputTransaction.ts`. It treats the hidden textarea
as a cumulative IME transaction and emits corrections through xterm's existing
core data event. It does not call a TE2 transport or infer terminal content
owned by the PTY.

The integration points are intentionally narrow:

- `src/browser/input/CompositionHelper.ts` selects the Android transaction.
- `src/browser/CoreBrowserTerminal.ts` owns focus, input, reset, and disposal lifecycle.
  While Android mode is active, printable text is accepted only through the
  cumulative textarea `input` projection; upstream `keypress` processing is
  bypassed. Keydown remains authoritative for non-text keys and modified
  terminal commands. Enter and Ctrl+C reseed the guarded Android projection
  immediately after xterm's accessibility clear, and ordinary printable
  keydown restores a missing guard before yielding to native textarea input.
  Its disposable `attachCustomInputEventHandler` hook runs before both
  `beforeinput` and `input`, survives terminal reset, and restores the guarded
  projection when an embedder claims an event. TE2's mobile Ctrl helper uses
  this source hook to translate Gboard's authoritative `InputEvent.data`
  without racing the helper textarea or duplicating the trailing input event.
- `src/common/Platform.ts` detects Android from the browser user agent.
- `css/xterm.css` keeps the native textarea detached and suppresses xterm's
  visible composition projection on Android.

Desktop and screen-reader composition retain the upstream path.

## Mobile Touch Ownership Patch

The browser terminal exposes a fork-owned, disposable
`attachCustomTouchEventHandler` hook. It runs synchronously from non-passive,
document-capture `touchstart`, `touchmove`, `touchend`, and `touchcancel`
listeners before rendered text spans or the legacy viewport can claim the
gesture. Xterm classifies movement past its threshold as scrolling exactly once
and passes that irreversible decision to the embedder. Returning `false`
force-cancels browser defaults and prevents the viewport from also processing
an embedder-owned gesture. Once any event is claimed, xterm retains ownership
through the remaining move/end/cancel events so sub-threshold movement cannot
leak back into Chromium's native scrolling. While the hook is attached, xterm
owns a transparent capture element above its renderer so text and blank cells
produce the same touch target and coordinate stream. The hook survives terminal
reset and releases both that source-owned element and its capture listeners
through its disposable.

Code TE2 and the standalone Terminal use this hook to give one mobile gesture
state machine deterministic ownership even when a touch begins on a DOM-rendered
text span. The fork also exposes `selectWordAt(column, row)` as a narrow public
bridge to xterm's existing word-boundary implementation, avoiding synthetic
double-click gestures. Selection handles and menus remain embedder UI rather
than xterm source.

## Install And Validate

Install from the npm lockfile without running unrelated native package scripts:

```bash
npm ci --ignore-scripts
npm run tsc
node bin/esbuild.mjs --prod
node bin/test_unit.js out-esbuild/browser/Terminal.test.js \
  out-esbuild/browser/input/AndroidInputTransaction.test.js \
  out-esbuild/browser/input/CompositionHelper.test.js \
  out-esbuild/browser/services/SelectionService.test.js --exit
```

## Build And Publish

After type checking, package the core and WebGL addon from the same source
revision. The atlas font shorthand is trimmed in
`addons/addon-webgl/src/TextureAtlas.ts` for Electromux canvas compatibility.

```bash
./node_modules/.bin/webpack --config webpack.config.js
(cd addons/addon-webgl && ../../node_modules/.bin/webpack)
```

`lib/xterm.js`, `lib/xterm.js.map`, and `out/` are generated. Do not edit or
commit them on this branch. TE2 publishes `xterm.js` and `xterm.css`; the source
map is intentionally not copied into the framework vendor tree.

## Rebase Workflow

Keep TE2 changes as a small commit stack above the upstream tag. To move to a
new upstream baseline, fetch upstream, create a temporary branch at the target,
then replay or quilt the TE2 commits in order. Resolve behavior in the readable
TypeScript and tests first, rebuild, and only then replace TE2's generated
vendor files.
