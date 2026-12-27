# Verify and roll back the MPANGO CHAT V2 local package

Use fictional data and one local service process only. Nothing in this package
is approval for production authentication, customer data, external services
or deployment. The quick-start app IDs and origins are local examples, not an
arbitrary-site registration flow.

## Clean build and run

From the candidate source root in a POSIX shell:

```sh
set -eu
lab=$(mktemp -d)
node examples/handoff/pack.mjs "$lab/v2"
npm ci --prefix "$lab/v2/examples/react" --ignore-scripts --no-audit --no-fund
cd "$lab/v2"
```

Use Node.js 24. Before running the tests, stop any local demos on 4173/4174,
4175, 4183/4184 and 4186. Set `CHROMIUM_PATH` to a compatible installed
Chromium executable. Alternatively, install the pinned Playwright Chromium
with `examples/react/node_modules/.bin/playwright install chromium`. React
18.3.1 and Playwright 1.62.0 are pinned in the example lockfile; initial
dependency/browser installation can use the normal package download channels.
The application rehearsal and tests use loopback only.

```sh
env -u CHAT_ASSISTANT -u CHAT_ASSISTANT_APPS -u CHAT_KNOWLEDGE_FILE -u CHAT_STATE_FILE \
  PLAYWRIGHT_PACKAGE="$PWD/examples/react/node_modules/playwright" \
  node --test --test-concurrency=1 tests/inbox/*.test.mjs tests/widget/*.test.mjs \
    tests/delivery/pack.test.mjs tests/delivery/quickstart.test.mjs tests/delivery/authorship.test.mjs
```

The 59 inherited checks include the original 38 plus 9 dock, 2 catalog,
6 assistant, and 4 takeover checks. The current build adds the package and
HTML guide checks above and the separate version check below. Existing
checks cover bilingual isolation and updates, incomplete evidence and
simulated failures, retry and reconnect, waiting and assignment, and late
results after handoff. Automated lookup is real local matching of approved
data. Controlled timeouts/failures inject a test selector; these are not
evidence about an external model.

## Actual two-version React check

Use the prior accepted manual-chat package at
`ec4da82465122ccc74e3d090aa6e219db7b3babe`. Its source includes knowledge
lookup, but not the automatic answer path. With that commit already in an
authorized local checkout, build an isolated previous package with its own
packer. From the candidate source root (before the `cd` above):

```sh
mkdir "$lab/prior-src"
git archive ec4da82465122ccc74e3d090aa6e219db7b3babe | tar -x -C "$lab/prior-src"
node "$lab/prior-src/examples/handoff/pack.mjs" "$lab/prior"
npm ci --prefix "$lab/prior/examples/react" --ignore-scripts --no-audit --no-fund
cd "$lab/v2"
MPANGO_PRIOR_PACKAGE="$lab/prior" node --test tests/delivery/react-version.test.mjs
```

That test starts and stops the two packages on the same loopback origins. It
exercises actual agent replies, an upgrade with retained history, a sourced
V2 reply, off-mode manual recovery, the earlier package with its backup,
and keyboard routing and saving with chat removed. The test state is
temporary; the old package never receives the new state.

## Operator backup and cleanup

1. Stop the prior inbox process. Save its state as a restricted backup,
   separate from both release directories. Back up the private knowledge
   file separately. Keep browser sessions private. Start the new version
   with a working copy of the state, fixed host URLs and the explicit
   catalog path. Backups can contain synthetic sign-in material.
2. To roll back, stop the new process, preserve its newer state separately,
   and start the previous package on a copy of its matching backup.
   Validate the old thread and manual service. This restores an earlier
   point in time, **not** later chats or browser sessions. Never point both
   services at the same writable file; migrations/compatibility with
   arbitrary versions and multi-process persistence are not proven.
3. To remove integration, remove the script or React hook (and its import),
   reload, navigate and save via keyboard, and verify there are no widget
   requests. The React demo route `/without-chat` is the removal comparison.
4. Stop the HTML, React and inbox processes started for the demo. Close the
   temporary visitor and agent profiles. Delete just the dedicated lab
   directory and the separately created demo HTML/runtime directory after
   verifying their paths. Do not delete a shared or active state file.
   The package contains only listed regular source files and fictional
   fixtures, no installed dependencies, operator catalog, sign-in material,
   logs, profiles, browser data or run state.

For hand-run C1, start timing after the inbox is ready and the external
page is still blank. Stop after the visitor sees the human reply. Report
browser/version, elapsed time, whether any help was used, and separately
whether results were scripted, human-operated or independently verified.


## Final-review regressions

The local inbox saves a submitted question before attempting an automatic
answer. The widget acknowledges that saved question while selection is pending;
a later handoff, close or restart does not undo it. Pending automatic work
does not resume after restart. Knowledge is checked again immediately before
publishing an automated answer; an invalidated selection is not reused. Old
answers remain historical records. New agent replies store a server-owned
attribution; legacy replies are neutral, and visitors never receive it.

The package test compares normalized relative paths with both path styles.
It checks real file and directory links where permitted. On Windows, if native
symlinks are denied, the test uses a directory junction to exercise the
destination and linked source-parent boundaries without elevated privileges.
The test reports the actual platform and branch; lexical Windows path coverage
on another OS is not native Windows acceptance.
