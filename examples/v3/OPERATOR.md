# V3.0 local operator and CTO handoff

Only use fictional shops and private local state. Tested with Node 24,
React 18.3.1 and the locked Playwright 1.62.0 dependency on Linux Chromium.
No production accounts, public hosting, model provider, billing or notifications.
Windows-native testing, other browsers, real sites and a real first-time user's
timing are separate checks and not established by Linux automation.

## Prepare (not part of merchant timing)

Run `node examples/handoff/pack.mjs NEW_ABSOLUTE_DIRECTORY` from the checkout.
Choose an existing parent and a new destination outside the sources; a quoted
path with spaces/non-ASCII is fine for V3. Work from that new package.
Install locked React and test dependencies with
`npm ci --prefix examples/react --ignore-scripts`; the blank HTML flow needs
none. Use `--offline` if the cache already contains them.

**POSIX terminal:**
```sh
private="$(mktemp -d)"
cp examples/handover/blank.html "$private/merchant.html"
export CHAT_SETUP=1 CHAT_STATE_FILE="$private/state.json"
node server/inbox/serve.mjs
```
**PowerShell terminal:**
```powershell
$private = Join-Path ([IO.Path]::GetTempPath()) ('mpango-v3-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $private | Out-Null
Copy-Item -LiteralPath examples/handover/blank.html -Destination (Join-Path $private 'merchant.html')
$env:CHAT_SETUP = '1'
$env:CHAT_STATE_FILE = Join-Path $private 'state.json'
node server/inbox/serve.mjs
```
In a separate terminal start `node examples/handover/host.mjs PATH_TO_MERCHANT_HTML`
using the private copy. Verify inbox on 4184 and blank host on 4198.
From another terminal with the same known private path, operator only:
`node examples/setup/access.mjs PRIVATE_STATE_FILE admin alder` and
`node examples/setup/access.mjs PRIVATE_STATE_FILE seat alder-care`.
Share codes privately with the appropriate synthetic roles, never in snippets,
screenshots, logs sent to others, or Git. Hand the merchant the addresses,
their seat/administrator access and the [one-page guide](./MERCHANT.md).
Record when ready; then separately time setup/copy, pasting/host, and visible
human reply. Record the execution method and first question that needed help.

## Freeze, upgrade, restore

* V2.5 source ref: `50e2dc231573bf0b19b98147993625c2e66e52fe`. Use `git archive`
  into a distinct source directory, then run **its own**
  `examples/handoff/pack.mjs` to a separate package. Keep its old script/URL,
  public app/knowledge files, locked deps and host entry unchanged. Repeat
  independently for V2 `30d6680e6c723d3638c9d2e9632e10401dc9d1d2` and old React
  `ec4da82465122ccc74e3d090aa6e219db7b3babe`. Do not build older packages
  using current sources. Use uncomplicated ASCII paths for older source and
  package directories, especially on platforms not yet verified.
* Stop the old state writer. Keep an untouched original V2.5 backup, then
  copy it to a **new V3 state file**. Run V3 against that copy with the exact
  old absolute configuration and knowledge paths; same loopback addresses,
  old embed and old host. For the Elm rehearsal preserve
  `CHAT_ASSISTANT=1` and `CHAT_ASSISTANT_APPS=elm_preview`. To exercise V3
  management as well, set `CHAT_SETUP=1`. Check the prior HTML conversation,
  and React sign-in, navigation and removal. Never use the same state file
  in two server processes.
* To roll back, stop V3; archive its **entire upgraded state** separately.
  Copy the untouched V2.5 backup to a new restore file, turn off
  `CHAT_SETUP`, and start the exact old package with its original config.
  Verify original chat, help link and form. V3-created apps, brand/drafts,
  new chats, confirmations, replies, follow-ups and use events are not in
  the restored state. They remain in the isolated V3 copy. Do not merge or
  import its JSON into V2.5. For this synthetic demo review the copy
  separately or discard after sign-off. A real migration needs its own
  retention and reconciliation approval.

## Verification entry points

From the V3 package, install locked dependencies in each of the four
packages and provide the absolute directories for `MPANGO_V25_PACKAGE`,
`MPANGO_V2_PACKAGE`, `MPANGO_PRIOR_PACKAGE` and an actual local
`CHROMIUM_PATH` executable. Run the matching entry below from the V3 package.
Both use the same test runner and work from a path with spaces.

POSIX:
```sh
: "${MPANGO_V25_PACKAGE:?set V2.5 package}" "${MPANGO_V2_PACKAGE:?set V2 package}" "${MPANGO_PRIOR_PACKAGE:?set old React package}" "${CHROMIUM_PATH:?set Chromium executable}"
node ./examples/v3/verify.mjs
```

PowerShell:
```powershell
& node ./examples/v3/verify.mjs
if ($LASTEXITCODE -ne 0) { throw "V3 verification exited with code $LASTEXITCODE" }
``` Stop rehearsal services before running tests. The
packager allowlists source and guides only; runtime identity, state, browser
profiles, logs and npm modules are not packaged. Supporting evidence belongs
in exact-SHA reports; independent verification and CTO terminal sign-off
are distinct from developer tests.
