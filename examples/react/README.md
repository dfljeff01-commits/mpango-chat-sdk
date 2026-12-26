# MPANGO CHAT React demo (local only)

The example runs real development-mode React 18.3.1 with StrictMode, using an
independent-origin widget and **simulated replies**, not a real message service.

From the repository root, use Node 20+:

```sh
npm ci --prefix examples/react
node examples/plain-html/serve.mjs widget
# In a second terminal:
npm start --prefix examples/react
```

Open http://127.0.0.1:4175 . Click Catalog / Orders / Account to mount, switch,
and unmount the entry; Account leaves the host form active without chat.
Disable chat unmounts it; re-enable it to start a new local demo conversation.
Stop both local servers with Ctrl+C.

## Use in an existing app

Use the source hook at [packages/react/index.mjs](../../packages/react/index.mjs)
with your existing React runtime. Import it from your local copy or workspace
package (there is no published npm package):

```jsx
import { useMpangoChat } from "./mpango-chat-react/index.mjs";

function SupportEntry() {
  const { state, retry } = useMpangoChat("http://127.0.0.1:4174/v1/widget.js");
  return state === "unavailable"
    ? <button type="button" onClick={retry}>Retry chat script</button>
    : null;
}
```

Use one stable script URL per document and do not include the plain HTML snippet
at the same time. The hook idempotently shares a loader across mounted entries.
The last cleanup destroys the visual widget; an in-flight script may still
finish downloading, but its managed mode will not mount without an owner.
The hook's `ready` means the loader is available, not that the iframe or any
message delivery is confirmed. The widget itself handles iframe retry and focus.
No conversation survives unmount; this build has no persistence. To opt out,
remove the entry and its import, then refresh. The demo's `/without-chat` route
serves a host without the hook import, for a no-request comparison.

## Browser verification

```sh
(cd examples/react && npx playwright install chromium)
PLAYWRIGHT_PACKAGE="$PWD/examples/react/node_modules/playwright" \
  node --test --test-concurrency=1 tests/widget/embed.test.mjs tests/widget/host-regression.test.mjs tests/widget/react.test.mjs
```

Use `CHROMIUM_PATH` if supplying a compatible local Chromium binary. The tests
start and stop their own loopback servers; stop manual instances first. Browsers
other than Chromium, real phones, assistive technologies, and production hosts
are outside this demo.
