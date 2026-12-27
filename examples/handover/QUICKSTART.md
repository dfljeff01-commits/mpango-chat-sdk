# MPANGO CHAT V2.5: local handover

This package is for a private loopback rehearsal. Use invented details only. It does not turn on CHAT in a real website or SaaS, send notifications, charge anyone, or give CHAT access to accounts, orders, payments or other records.

## A. Operator: prepare the service (time this separately)

Requirements: Node.js 24 for tested compatibility, npm, a local browser, and free loopback ports 4184, 4197 and 4198. From the source checkout run `node examples/handoff/pack.mjs ABSOLUTE_NEW_DIRECTORY`. Use the resulting package as the working directory for every terminal below. Dependencies are locked; do not install them in the source checkout. HTML alone requires no npm install. For React:

```text
npm ci --prefix examples/react --ignore-scripts
```

If all locked dependencies are already cached, add `--offline`. No runtime link to an external model or account is configured.

**POSIX, service terminal:**

```sh
export CHAT_APPS_FILE="$PWD/examples/handover/apps.json"
export CHAT_KNOWLEDGE_FILE="$PWD/examples/handover/knowledge.json"
export CHAT_ASSISTANT=1 CHAT_ASSISTANT_APPS=elm_preview
export CHAT_STATE_FILE="$(mktemp -d)/state.json"
printf 'Demo state file (keep locally): %s\n' "$CHAT_STATE_FILE"
node server/inbox/serve.mjs
```

**PowerShell, service terminal:**

```powershell
$env:CHAT_APPS_FILE = (Resolve-Path examples/handover/apps.json).Path
$env:CHAT_KNOWLEDGE_FILE = (Resolve-Path examples/handover/knowledge.json).Path
$env:CHAT_ASSISTANT = '1'
$env:CHAT_ASSISTANT_APPS = 'elm_preview'
$stateDir = Join-Path ([IO.Path]::GetTempPath()) ('mpango-demo-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $stateDir | Out-Null
$env:CHAT_STATE_FILE = Join-Path $stateDir 'state.json'
Write-Host "Demo state file (keep locally): $env:CHAT_STATE_FILE"
node server/inbox/serve.mjs
```

In the service terminal output find the synthetic `elm-intake code`. Pass that code privately to the person operating the mock inbox (not into HTML or a report). Check http://127.0.0.1:4184/inbox renders. Share the script line from the first line printed by `node server/inbox/embed.mjs elm_preview` with the host operator; set `CHAT_APPS_FILE` in that terminal to the same absolute file (see above). The second printed line is a React script URL. Stop preparation timing when the inbox, application configuration, and synthetic seat are ready. A source answer is a published, scoped literal from the local EN/SW catalog. Only `elm_preview` is enabled for that assistant; other apps remain manual. A trial request is not sent to any external service.

## B. Site operator: start from a page without the widget (separate stopwatch)

1. Copy `examples/handover/blank.html` to a temp working HTML file (e.g. `cp examples/handover/blank.html /tmp/elm-preview.html` or `Copy-Item examples/handover/blank.html "$env:TEMP/elm-preview.html"`). Paste the supplied line before the closing body tag. For this fixture the line is:
   ```html
   <script async src="http://127.0.0.1:4184/v1/widget.js?appId=elm_preview&amp;mode=human&amp;locale=en"></script>
   ```
   Start `node examples/handover/host.mjs PATH_TO_YOUR_COPY` in another terminal. Open http://127.0.0.1:4198/ in the visitor window.
2. Click **Chat with us** and send **When are you open?**. See the answer and **Elm sample desk hours (v1)**. For the separate Swahili rehearsal, choose Kiswahili and ask **Mnafungua lini?**, then look for **Saa za mfano za Elm (v1)**.
3. Click **Ask about a trial** → select a topic → **Review request** → **Confirm request**. Read the receipt. It means received, not yet taken by a human.
4. In a separate window open the prepared inbox. Sign in with the synthetic Elm seat. Choose the `elm_preview` trial, **Accept conversation**, then send a short invented reply. Return to the visitor and verify that exact reply. Stop the stopwatch. Record whether the written guide was enough and the first place that needed explanation. Label manual clicks, agent-driven UI and scripts accurately; script timings alone say nothing about a new user's time.
5. Remove only the script line and reload. The original **Existing support** and **Save preference** still work with zero CHAT requests. If CHAT is unavailable, the independent host form and support route are still usable. Leave one official entry point in any later real trial; this demo exposes both for a deliberate recovery check.

## C. React: independently rehearse signed-in help

With React dependencies and service prepared, run the separate host in another terminal:

- POSIX: `CHAT_APPS_FILE="$PWD/examples/handover/apps.json" node examples/session/serve.mjs`.
- PowerShell: `$env:CHAT_APPS_FILE=(Resolve-Path examples/handover/apps.json).Path; node examples/session/serve.mjs`.

Open http://127.0.0.1:4197/saas/?view=react. Use only the page's invented identities. **Sign in: Linden / Lee**, open chat, send a help question, navigate to **Account page** and reopen. Switch to **Linden / River** or **Rowan / Lee**; the former chat and draft must disappear. The following is the minimal integration component for a host already using React (use its local hook module and the URL selected by the host server):

```jsx
import { useMpangoChat } from "./mpango-chat-react.js";
export function AccountSupport({ serverSelectedScript, enabled }) {
  useMpangoChat(enabled ? serverSelectedScript : null);
  return null;
}
```

Do not paste the HTML snippet into the same page as the hook. For a member app, the generated React URL includes `session=host`. The authority is still the host server, not a browser-selectable member ID. It returns a short session ticket from `/saas/chat-session`; the CHAT server independently validates it at the configured `/chat-verify`. [Session contract and limits](../session/README.md). The demo uses loopback and synthetic sessions only.

Try **Disable account widget**, **Enable account widget**, and **Remove account widget**. Then use the original help text and save the sample form. Open the same host at `/saas/?view=react&chat=off` (or restart with `SESSION_CHAT=0`) to verify the host without a widget even on reload. Host login and logout remain independent.

## D. Back up, restore and clean up

1. Stop CHAT before copying its single demo state file. Retain exact V2 package **30d6680e6c723d3638c9d2e9632e10401dc9d1d2**, its locked dependencies and its unmodified state backup separately. For this rehearsal never run V2 against a file already written by V2.5. POSIX `cp -p "$OLD_STATE" "$BACKUP"`; PowerShell `Copy-Item -LiteralPath $oldState -Destination $backup`. Use new, private paths per version.
2. Start V2.5 with a copy of the backup, never the original. Point the host at V2.5 and verify that a pre-upgrade chat and its authorized replies still appear. New chats, messages, trial and login context are written to the V2.5 copy.
3. To undo, first detach the new widget or restore the previous embed and existing entry point. Stop the upgrade processes. Keep the upgraded state offline in a separate archive, then start the exact V2 package against a fresh copy of the original backup and original settings. Re-read a known pre-upgrade chat. Post-cutover records are **not** in the restored copy; don't merge JSON state or silently discard the archived copy. An operator must separately decide what to retain or re-enter after a real authorized test.
4. Stop the three terminal processes with Ctrl+C. Keep any local synthetic evidence you need; remove only your temporary HTML work file and disposable state copies. A clean package contains no generated credentials, state, archives, browser profiles, logs or dependencies. It is not a public release or migration promise.

Regression environment: use independent `MPANGO_PRIOR_PACKAGE` (old React control `ec4da82`) and `MPANGO_V2_PACKAGE` (repair `30d6680e...`), each built from its own source and with locked dependencies as required. Run `node --test --test-concurrency=1 tests/inbox/*.test.mjs tests/widget/*.test.mjs tests/delivery/*.test.mjs` using a local Chromium path and Playwright from the locked React example as needed.

## E. Cross-platform path and identity regression

To rehearse a path with spaces and non-ASCII characters, use a fresh output folder and quote it as one argument. Use a Node process and shell on the target OS; keep the exact V2 and older React controls in separate directories.

- POSIX: `node examples/handoff/pack.mjs "/tmp/MPANGO trial 接入"`. From that package, set `MPANGO_V2_PACKAGE`, `MPANGO_PRIOR_PACKAGE`, `CHROMIUM_PATH` and `PLAYWRIGHT_PACKAGE` to the exact installed locations, quoting each value. Use `node --test --test-concurrency=1 tests/delivery/handover.test.mjs tests/delivery/mount.test.mjs tests/delivery/session.test.mjs tests/delivery/trial.test.mjs tests/delivery/bridge.test.mjs`.
- PowerShell: `$bundle = Join-Path $env:TEMP 'MPANGO trial 接入'; node examples/handoff/pack.mjs $bundle; Set-Location -LiteralPath $bundle`. Set the same four environment variables using `$env:NAME = 'absolute path'` (the prior package paths are directories, the Playwright package path is its module folder, and the Chromium path is the actual executable). Run the same explicit five-file command. Use a new folder if the chosen destination already exists.

In the fictional SaaS, open Anonymous support, send one question and leave a draft. Refresh once without switching identity: the same guest thread is retained. Sign in, then sign out or switch members and reopen Anonymous support: neither the old guest thread nor its draft should return. Returning to the original signed-in member still restores that member's own history. Do not clear all website storage to pass this check. The Windows-native evidence is recorded separately from POSIX.
