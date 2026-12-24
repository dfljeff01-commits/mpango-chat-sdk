# MPANGO CHAT · local human inbox

This example uses two independent browser contexts to exchange real messages
through a local Node.js process, without using real customer data, a hosted
service, or an AI model. A simulated reply is never generated in human mode.

## Start and reset

Use Node.js 24. From the repository root, run `npm ci --prefix examples/react`.
In three terminals, start:

1. `node server/inbox/serve.mjs` — agent inbox: <http://127.0.0.1:4184/inbox>.
   The terminal prints a fresh, synthetic sign-in code. Enter it only in that
   inbox; do not put it in a customer page, configuration file or screenshot.
2. `node examples/inbox/serve.mjs` — HTML shop: <http://127.0.0.1:4183/>.
3. `node examples/react/serve.mjs` — React shop: <http://127.0.0.1:4175/human>.

Stop each with Ctrl-C. Restart the inbox process to clear all conversations,
tokens and sign-ins. Reload visitor pages and sign in again with the new code.
Closing or remounting a visitor iframe starts a new visitor session; hide the
chat with its close button to keep the current session.

## Integrate this local example

The HTML host uses one script and no host server integration:

```html
<script async src="http://127.0.0.1:4184/v1/widget.js" data-app-id="local_html"></script>
```

The React demo uses the same hook as the simulation at `/`, with a different script URL when human support is enabled:

```js
useMpangoChat("http://127.0.0.1:4184/v1/widget.js?appId=local_react&dock=left");
```

The service binds the two sample app IDs to the exact loopback host origins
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

**Accepted by local service** means the service stored the message in its
in-memory conversation. **Displayed to agent/visitor** appears only after the
opposite open page renders the message and acknowledges it. This is not a
human read receipt. Stop the inbox process without reloading the host and
try another message. The draft stays in the input, the new message isn't
marked delivered, and the React shop's Save button still works.

A visitor session token only accesses its own conversation. The inbox requires
the per-run agent code and accepting the conversation before replying. These
are local demo controls, not production authentication: there is no durable
storage, multi-tenant identity, account recovery, reconnect after process
restart, deployed origin configuration, or external delivery.

## Automated checks

Install Chromium for Playwright with
`npm --prefix examples/react exec -- playwright install chromium`, or supply a
compatible local Chromium binary through `CHROMIUM_PATH`. Run:

```sh
PLAYWRIGHT_PACKAGE="$PWD/examples/react/node_modules/playwright" \
  node --test --test-concurrency=1 tests/widget/embed.test.mjs \
  tests/widget/host-regression.test.mjs tests/widget/react.test.mjs \
  tests/widget/inbox.test.mjs
```

Stop any manually started examples before testing. Tests run their own
loopback processes on ports 4173–4175 and 4183–4184.
