# Integrate with an independent rehearsal site

**HTML:** On the site's saved page, put the generated, unmodified **HTML
snippet** once before `</body>`. The exact browser origin must match the
app's registered address. The blank sample in `examples/handover/blank.html`
includes a separate support route and a native form for recovery checks.

**React:** With a locally bundled `packages/react/index.mjs` and your
application's React dependency, mount one component. Use the **URL** in the
generated React snippet, not the HTML script and not an admin code:

```jsx
import { useMpangoChat } from "./mpango-chat-react.mjs";
export function Help({ enabled, scriptUrl }) {
  useMpangoChat(enabled ? scriptUrl : null);
  return null;
}
```

Keep the URL stable for one app while navigating. Unmount or pass `null`
to remove. The existing host's authentication and fallback support stay
independent. Managed apps are anonymous support only. An existing
V2.5 signed-in app keeps its existing server-selected URL and host
identity contract, including `session=host`: see [session
contract](../session/README.md). Public static app and bilingual local
knowledge examples are [apps.json](../handover/apps.json) and
[knowledge.json](../handover/knowledge.json); neither contains credentials.
See [operator notes](./OPERATOR.md) for an old-package rollback.
