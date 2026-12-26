# MPANGO CHAT · local human inbox

This example uses two independent browser contexts to exchange real messages
through a local Node.js process, without using real customer data, a hosted
service, or an AI model. A simulated reply is never generated in human mode.

## Start and reset

Use Node.js 24. From the repository root, run `npm ci --prefix examples/react`.
In three terminals, start:

1. Set `CHAT_STATE_FILE` to a writable path **outside the repository**, then run
   `node server/inbox/serve.mjs` — agent inbox: <http://127.0.0.1:4184/inbox>.
   Example on a POSIX shell: `CHAT_STATE_FILE=/tmp/mpango-demo/state.json node server/inbox/serve.mjs`.
   The terminal prints synthetic agent codes. Enter a code only in the inbox.
   Do not publish codes, screenshots of them, or the state file. Keep one inbox
   process per state file.
2. `node examples/inbox/serve.mjs` — Cedar HTML: <http://127.0.0.1:4183/>; Harbor HTML: <http://127.0.0.1:4183/harbor>.
3. `node examples/react/serve.mjs` — React shop: <http://127.0.0.1:4175/human>.

Stop each with Ctrl-C. With the same state file, restart the backend and
refresh the same browser tabs to restore authorized history. To reset, stop
the process and start with a new state path; existing tabs must start new
sessions. Without `CHAT_STATE_FILE` the process is intentionally ephemeral
and restarts empty. **End visitor session** and **Sign out** clear local
state. When online they also revoke the server-side token; an offline
sign-out explicitly reports the unconfirmed revocation.

## Integrate this local example

The HTML host uses one script and no host server integration:

```html
<script async src="http://127.0.0.1:4184/v1/widget.js" data-app-id="local_html"></script>
```

The React demo uses the same hook as the simulation at `/`, with a different script URL when human support is enabled:

```js
useMpangoChat("http://127.0.0.1:4184/v1/widget.js?appId=local_react&dock=left");
```

The service binds the four sample app IDs (including `local_handoff`) to the exact loopback host origins
listed in `server/inbox/serve.mjs`. The iframe is delivered by the service,
so the shops need no message routes. The React example uses `dock=left`
to keep its fixed lower-right Save button unobstructed on desktop. On narrow
screens, close the panel to use controls behind it without losing the draft. The plain HTML and React simulation
paths continue to use the independent widget server at port 4174.

## Verify the handoff

Open both shops and the agent inbox in separate browser profiles or contexts.
In both shops, open **Chat with us** and enter different fictional requests.
After signing in, check the two distinct app IDs, conversation IDs and unread
counts. Select the HTML conversation, click **Accept conversation**, and read
the actual text. Reply from the agent, then answer again from that visitor
and finish with another agent reply. The other shop should see none of those
replies. Switch to its conversation and reply separately.

**Accepted by local service** means the service stored the message. When a
state file is configured, the success acknowledgment follows the file replacement. **Displayed to agent/visitor** appears only after the
opposite open page renders the message and acknowledges it. This is not a
human read receipt. Stop the inbox process without reloading the host and
try another message. The draft stays in the input, the new message isn't
marked delivered, and the React shop's Save button still works.

## Isolation matrix

| Identity | Cedar HTML | Cedar React | Blank host `local_handoff` | Harbor HTML |
| --- | --- | --- | --- | --- |
| Cedar Sales (first synthetic code) | Allowed | Allowed | Allowed | Denied |
| Cedar Shop Only | Allowed | Denied | Denied | Denied |
| Cedar Handoff (`cedar-handoff`) | Allowed | Allowed | Allowed | Denied |
| Harbor Support | Denied | Denied | Denied | Allowed |
| Cedar Observer | Denied | Denied | Denied | Denied |
| Visitor | Own conversation only | Own conversation only | Own conversation only | Own conversation only |

An allowed agent can list unread counts only within its app grants and must
accept a conversation to read its transcript or reply. Conversation IDs and
public app IDs are not credentials. Each guest token grants one conversation.
Use separate browser contexts for two visitors to the same app. To test a
company switch, sign out of Cedar then sign in as Harbor in the same tab;
the Cedar history, drafts and unread list must not appear.

If the service fails after storing a message but before acknowledging it,
retry the unchanged draft. The original request ID is scoped to that
conversation and sender role. The visitor retains the draft and retry ID in
the same tab across refresh. An agent can retry the unchanged reply in the
same signed-in page. If the text is edited, the next attempt is a new
message. **Accepted** does not mean displayed, and **Displayed** does not
mean a person read it. Nothing sends automatically on reconnect.

This is a synthetic loopback demo, not production authentication or a
production database. No external identity provider, multi-process storage,
background message delivery, cross-device session resume or live data.
It stores synthetic demo tokens and messages locally without encryption.
Only process restart was tested, not host power failure or filesystem damage.

## Automated checks

Install Chromium for Playwright with
`npm --prefix examples/react exec -- playwright install chromium`, or supply a
compatible local Chromium binary through `CHROMIUM_PATH`. Run:

```sh
PLAYWRIGHT_PACKAGE="$PWD/examples/react/node_modules/playwright" \
  node --test --test-concurrency=1 tests/widget/embed.test.mjs \
  tests/widget/host-regression.test.mjs tests/widget/react.test.mjs \
  tests/widget/inbox.test.mjs tests/widget/isolation.test.mjs
```

Stop any manually started examples before testing. Tests run their own
loopback processes on ports 4173–4175 and 4183–4184.
