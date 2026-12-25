# MPANGO CHAT · local handoff quick start

**For the V2 assistant, start with [the V2 quick start](V2-QUICKSTART.md).** The steps below are for the manual-chat handoff.

**Local only.** Use fictional names and messages. No customer data, external
platform, model, or deployment. Node.js 24 is required. Use only
`127.0.0.1`. Before starting, free the ports you will use: inbox **4184**,
blank HTML host **4186**, React **4175**, and sample shops **4173/4174**
(simulated) or **4183** (human). Stop those demos before running tests,
which start their own servers on the same ports.

1. From this folder's repository root, start the local inbox:
   `node server/inbox/serve.mjs`. Open <http://127.0.0.1:4184/inbox> in
   a separate browser profile and sign in with the first synthetic code in
   the terminal. For a second Cedar agent, use the `cedar-handoff` code in a
   second profile. Do not copy either code into a host page.
2. Create a blank HTML file outside the repository and add just this to it:

   ```html
   <script async src="http://127.0.0.1:4184/v1/widget.js" data-app-id="local_handoff"></script>
   ```

   Run `node examples/handoff/host.mjs /path/to/index.html` and visit
   <http://127.0.0.1:4186/>. The supported public config for this app is
   `local_handoff` and precisely that host origin.
3. Open **Chat with us**, send a fictional question, then in the inbox accept
   the conversation and send a reply. Check the reply in the visitor window.
   Both sides can switch **Language** between English and Kiswahili without
   altering any message. For Kiswahili from initial load, set `data-locale="sw"`
   on the snippet (React can use `&locale=sw`). After a disconnect, resend the unchanged draft once
   the service is available. It will not send automatically. A longer startup
   or retry shows a non-interactive loading notice in the configured language.
   Agent sign-in and session restoration announce their progress; if restore
   fails, retry recovery or choose a different sign-in.
4. In the assigned agent's inbox choose **Transfer to → cedar-handoff**,
   then **Transfer conversation**. The visitor sees the transfer notice.
   The second agent opens the same conversation and can reply; the first
   agent can no longer reply or read the transcript. **End conversation**
   keeps history in the closed thread but prevents new messages. The visitor's
   **Start a new conversation** creates a separate thread without the old
   transcript. **End visitor session** instead clears the browser's session.

For a persistent recovery rehearsal, start the inbox with
`CHAT_STATE_FILE=/tmp/mpango-demo/state.json` and reuse that file on restart.
Use a new file to reset; never share that file or run two services against it.
See [sample accounts and isolation](../inbox/README.md).

## React integration, upgrade, rollback, removal

Install the locked example dependencies with `npm ci --prefix examples/react`.
Run `node examples/react/serve.mjs` and visit
<http://127.0.0.1:4175/human>. In an existing React app, use the hook in
`packages/react/index.mjs` and keep its public script URL stable across routes:
`useMpangoChat("http://127.0.0.1:4184/v1/widget.js?appId=local_react&dock=left")`.
Only that URL, app ID and host origin are needed; no service key.

Keep each previous local package copy. To upgrade, back up your demo state
file while stopped and restart from the new package directory. To roll back,
stop the new process and start the old package with the matching state backup
and unchanged URLs. Do not open a new or changed state file in an old package
without checking compatibility. Changes since the backup are not recovered by
rollback. The old host does not need a backend change. To remove, remove the hook
and any script tag, reload, and verify the Save button and page routes still
work with no widget requests. The provided `/without-chat` page is that
comparison. To repeat the browser comparison with a prior package containing
the React and inbox examples, run
`node examples/handoff/check-react-transition.mjs /path/to/previous-package`
with both packages' React dependencies installed and ports free. It launches
prior → new → prior in sequence and checks removal with a real route and Save.

## Build, verify, clean

From the repository root make a local package in a new directory outside this
checkout: `node examples/handoff/pack.mjs /tmp/mpango-handoff-packet`.
Run the steps above from that directory. No build artifacts, state files, or
credentials are copied from the source. Install the local React dependencies
there, and install Chromium through Playwright or point `CHROMIUM_PATH` at a
compatible local Chromium. Then run:

```sh
PLAYWRIGHT_PACKAGE="$PWD/examples/react/node_modules/playwright" \
  node --test --test-concurrency=1 tests/widget/*.test.mjs
```

Stop each demo process with Ctrl-C. Remove only the temporary package, your
test HTML, and whichever test state file you explicitly created.
The package is not suitable for production authentication, real user data,
other configured origins, or external delivery. Language coverage is limited
to the local chat UI, not machine translation or assistance with message text.

The packaged browser suite also checks loading and retry notice bounds (including
the text) for both dock positions, both supported languages, and 390px/1280px
viewports. The React human example is covered with its left dock and a delayed
Swahili frame. Standalone hosts can choose the left corner by adding
`?dock=left` to the widget script URL; the default is the right corner.

The optional [local bilingual knowledge catalog](../knowledge/README.md) is
off by default. Verify it separately with `node --test tests/inbox/knowledge.test.mjs`
while no other process is using port 4184.

For the optional automatic assistant and publication steps, see the knowledge
guide. Include `tests/inbox/*.test.mjs` with the browser suite for the
assistant's offline selector and local service checks.
