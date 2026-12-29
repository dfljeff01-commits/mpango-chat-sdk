# V4.0 rehearsal: maintainer and CTO

Local loopback only. Use a fictional shop and private disposable files. No
production or customer data. See [merchant steps](MERCHANT.md) and [host steps](INTEGRATE.md).

## 1. Use an unpacked candidate

Use Node.js 24 or later and a local browser. Open a terminal in the unpacked
package and run:
```sh
node examples/v4/start.mjs
```
No npm install is needed for this plain HTML rehearsal. Leave this terminal
open. It prints the local addresses and a new private rehearsal directory,
not sign-in codes. The website maintainer opens the blank site on 4198 and
edits its private `merchant.html` copy; the merchant uses setup on 4184 after
the operator creates a fictional shop. See steps 1–4 below. Use the printed
directory as `private` in the operator instructions. Record command-to-ready
and fictional role preparation separately.

Type `stop` and press Enter, or press Ctrl+C, to close both services. To keep
the local setup and private page, explicitly run
`node examples/v4/start.mjs --reuse "ABSOLUTE_PRINTED_DIRECTORY"`.
Without `--reuse` a new independent directory is created. If either port is
busy, stop the owning rehearsal from its original terminal and retry; the
launcher does not stop it for you. Keep the private directory out of Git and
do not use it for real data.

### Prepare the fictional roles and test the first reply

1. Check `http://127.0.0.1:4184/inbox` and the blank
   `http://127.0.0.1:4198`. In a separate terminal use
   `node examples/setup/access.mjs "ABSOLUTE_PRIVATE_DIRECTORY/state.json" operator`.
   Replace the quoted argument with the printed directory and its state.json.
   Leave the first terminal running; use this same command in POSIX or PowerShell.
   Enter the result privately in `http://127.0.0.1:4184/onboard`.
2. Open a new fictional shop with two different seats. Hand the proper code
   only to each rehearsal role; use **Clear displayed codes** when finished.
   If needed, recover your own synthetic role with the same utility and
   `admin SHOP` or `seat SEAT`. Never paste codes into Git, screenshots,
   chat transcripts sent to reviewers, or the website.
3. Time preparation and new-shop opening separately. Start merchant timing
   when the service and merchant/seat roles are ready. Record app setup/copy,
   embedding and enablement, then the first human reply visible to the visitor.
   Browser automation is a rehearsal with known steps, not first-use evidence.
   Record where a new person needs help in a separate human trial.
4. Reproduce previously accepted flows with the full suite: English/Kiswahili
   citations, real handoff, closed pending trial, shift change, and ledger.
   Validate the React member route, host's own login/navigation/form, and
   unmount. Use [the member demo](../session/README.md); install locked
   dependencies with `npm ci --prefix examples/react --ignore-scripts`.

Use the complete application ID from the card, not the short suffix.
If either service stops responding, check 4184 and 4198 and the launcher
terminal. Restart using the quoted private directory with `--reuse` rather
than creating a new store. Disable and remove the widget; check the original
Save and Help remain usable.

### Optional manual startup

Start the local service on 4184 and,
in another terminal, serve the private HTML file on 4198 with
`node examples/handover/host.mjs "ABSOLUTE_PATH_TO_MERCHANT_HTML"`.
Keep track of that absolute path across terminals.

POSIX:
```sh
private="$(mktemp -d)"
cp examples/handover/blank.html "$private/merchant.html"
export CHAT_SETUP=1 CHAT_ONBOARD=1 CHAT_STATE_FILE="$private/state.json"
node server/inbox/serve.mjs
```

PowerShell:
```powershell
$private = Join-Path ([IO.Path]::GetTempPath()) ('mpango-v4-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $private | Out-Null
Copy-Item -LiteralPath examples/handover/blank.html -Destination (Join-Path $private 'merchant.html')
$env:CHAT_SETUP = '1'
$env:CHAT_ONBOARD = '1'
$env:CHAT_STATE_FILE = Join-Path $private 'state.json'
node server/inbox/serve.mjs
```

## 2. Build from source

From the exact source archive run `node examples/handoff/pack.mjs "ABSOLUTE_NEW_DIRECTORY"`.
The parent must exist. The destination must be new and outside the source.
Use Git archives, not a checkout that rewrites committed line endings.
To try the resulting package without installing dependencies, use section 1.

## 3. Full maintainer verification

### Use the original package for upgrade and rollback

Build each reference from its own source and its own packager:

| Package | Exact source commit | Verification variable |
| --- | --- | --- |
| Sequence 18 | `529dc76e4fd2b13a46f050ee30fab53932afda15` | `MPANGO_V18_PACKAGE` |
| V3.0 | `78ae37eb81e20c2f5b1eea58838c6f4652454a4e` | `MPANGO_V3_PACKAGE` |
| V2.5 | `50e2dc231573bf0b19b98147993625c2e66e52fe` | `MPANGO_V25_PACKAGE` |
| V2.0 | `30d6680e6c723d3638c9d2e9632e10401dc9d1d2` | `MPANGO_V2_PACKAGE` |
| Prior React | `ec4da82465122ccc74e3d090aa6e219db7b3babe` | `MPANGO_PRIOR_PACKAGE` |

From a checkout that contains those commits, use
`git archive --format=tar --output="ABSOLUTE_ARCHIVE_PATH" EXACT_COMMIT`,
extract it to a newly created source directory with
`tar -xf "ABSOLUTE_ARCHIVE_PATH" -C "ABSOLUTE_SOURCE_DIRECTORY"`, then run that
directory's `node examples/handoff/pack.mjs "NEW_ABSOLUTE_PACKAGE_PATH"`.
These commands are the same in POSIX and PowerShell. Replace only the
placeholders, keeping the quotes around each path. Create the source
directory beforehand; leave the package directory itself uncreated.
Keep all six package directories (candidate and five references) separate.
Store private state outside the packages. Install locked dependencies with
`npm ci --prefix examples/react --ignore-scripts` in each package, not in
its source tree. Sequence 18 permits only `examples/react/node_modules` as
an installation artifact. To reproduce its manifest, archive the exact
commit, run the original packer, and compare the raw-byte SHA-256 of each
of the 108 files, keyed by relative slash-delimited path, with
[v18-manifest.json](v18-manifest.json). Do not normalize bytes.

Use V3 to create an enabled HTML app, publish a brand, make a visitor inquiry
and leave a trial pending. Exercise signed-in React help with the frozen
local fixture. Keep the exact public snippets, origins and config paths.
Stop the V3 writer; make an untouched backup and a separate V4 working copy
of its state. Start V4 with that copy and old settings. Verify the old app,
brand, prior messages and pending trial; make a new synthetic change.

To roll back, stop V4, save its **entire** working copy to a private archive,
and copy the untouched V3 backup to a new restore file. Start the actual V3
package with the original settings and the restore file, never the V4 file.
Verify the original app, host, brand, messages and pending status. New shops,
apps, knowledge, replies and changes made in V4 stay in the V4 archive
only. They are not reconciled into V3 or silently discarded. After sign-off,
remove only this rehearsal's private files and archive if no evidence is
needed. A real migration requires a separate approved retention plan.

### Verify and clean up

Stop all rehearsal processes first. In the candidate directory, provide five
reference directories and the actual Chromium executable before running.

POSIX:
```sh
export MPANGO_V18_PACKAGE="/absolute/Sequence 18"
export MPANGO_V3_PACKAGE="/absolute/V3"
export MPANGO_V25_PACKAGE="/absolute/V2.5"
export MPANGO_V2_PACKAGE="/absolute/V2"
export MPANGO_PRIOR_PACKAGE="/absolute/Prior React"
export CHROMIUM_PATH="/absolute/Chrome"
node ./examples/v4/verify.mjs
```

PowerShell:
```powershell
$env:MPANGO_V18_PACKAGE = 'C:\Rehearsal\Sequence 18'
$env:MPANGO_V3_PACKAGE = 'C:\Rehearsal\V3'
$env:MPANGO_V25_PACKAGE = 'C:\Rehearsal\V2.5'
$env:MPANGO_V2_PACKAGE = 'C:\Rehearsal\V2'
$env:MPANGO_PRIOR_PACKAGE = 'C:\Rehearsal\Prior React'
$env:CHROMIUM_PATH = 'C:\Rehearsal\Chrome.exe'
node ./examples/v4/verify.mjs
```

The runner rejects missing paths, package aliases and a wrong sequence 18
package before starting the suite. The standalone sequence 18 rollback
test uses the same identity check before starting its old service.

Check the exit status (`$?` in POSIX, `$LASTEXITCODE` in PowerShell), counts,
timings, test browser/OS and the distinct old/new packages used. For a
missing app, first check the exact origin/port, whether the private service
is running and whether the app is enabled. For member help, check the host
contract instead of switching to anonymous. Leave original support available.
Disable the sample app, remove/unmount the widget, stop the terminal processes,
then dispose of the dedicated rehearsal files as directed above. The whitelist
package contains no credentials, state, dependencies, browser profile or run
logs. Keep the exact-candidate MJ and Lee results separate. CTO reruns on
native Windows; Linux tests do not establish native, real-device, real-host
or first-time-person readiness. No merge or deployment is implied.

### After moving a website

Use **Usage and work queue** to distinguish the recorded website on each
conversation and dated event. The application ID stays the same. Current
authorized seats can accept old waiting work, review its original history,
transfer it, end it, and archive a closed pending trial with a reason.
Those actions do not send a reply, mark a trial followed up, or move its
history to the corrected website. Unassigned old cases remain available
to the current receiving group; already assigned work follows the routing
change. The old visitor channel is unavailable; leave existing support on
both sites. Restart and repeat the authorized inbox review if the work was
already stranded before installing the repair. Do not edit state or restore
the old origin just to close its remaining work.

For consecutive website/routing edits, wait for the current save result.
Each app card shows its own save result, website, primary, relief, and
routing version. While that app is saving, its controls are locked; other
apps can still save. If one app's read fails, that card keeps its recovery
button even if another app refreshed the list.
If the save is not confirmed, compare the freshly read settings before taking
any further action. If that read is unavailable, use **Reload current
routing** before retrying. A lost response alone does not mean the write
failed; the app never automatically sends another save.

In setup, unsaved routing, brand and knowledge input stays in the current
shop's page when another app refreshes the list. The unsaved label means
the input is not active. If the saved version for that editor changes,
review the warning and copy what you need before choosing **Discard edits
and load current settings**. Setup does not automatically save, publish
or carry unsaved inputs across sign-out, expiry or page reload.

Setup also keeps the latest confirmed brand and knowledge version for each
application in the signed-in page. A delayed list can still apply a current
website change but cannot bring back an earlier saved draft or its publish
action. Saving a draft remains private until the administrator chooses to
publish; refresh does not write or publish anything.

### Local installation check

On the practice host, open **Local installation check**. Ask the shop owner to
confirm the application ID, exact website origin and enabled status in Merchant
Setup. Enter those three values locally, then run the check again after each
change. It observes this practice page only. It does not visit other sites,
read the chat frame, send a message or change your settings.

A ready entry means the current page has the matching, responsive local widget.
It does not prove a customer can reach an agent or that anyone replied. If
confirmation is needed, check the saved configuration, reload the host and,
for a member application, sign in on the host before testing again. If chat
stops responding, check the local launcher first; the original form and help
remain separate.

## Batch 19: compare and restore sequence 18

Use the frozen sequence 18 reference above.
Create state in sequence 18 and stop its writer before taking a backup.
Run the candidate from a working copy. Stop it and preserve the new state
separately. Restore sequence 18 from the untouched backup in a new location;
never start it on the candidate's live data. Verify the old and new data stay
separate and compare the backup bytes. No production data or rollout is implied.
