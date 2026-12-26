# MPANGO CHAT V2 · local quick start

**Local rehearsal only.** Node.js 24, fictional data, and loopback only.
Use a separate browser profile for the agent. Free ports 4184, 4186 and
4175. From the package root in a POSIX shell:

```sh
run=$(mktemp -d)
cp examples/handoff/quickstart-knowledge.json "$run/knowledge.json"
chmod 600 "$run/knowledge.json"
CHAT_ASSISTANT=1 CHAT_ASSISTANT_APPS=local_handoff,local_react \
  CHAT_KNOWLEDGE_FILE="$run/knowledge.json" \
  CHAT_STATE_FILE="$run/state.json" node server/inbox/serve.mjs
```

1. **Start the HTML timer once the inbox prints its local URL.** Create a
   blank page outside the package in a private temp directory and paste:

   ```html
   <script async src="http://127.0.0.1:4184/v1/widget.js" data-app-id="local_handoff"></script>
   ```

   In a second terminal from the package root run
   `node examples/handoff/host.mjs /absolute/path/to/index.html` and open
   <http://127.0.0.1:4186/>.
2. Open **Chat with us** and send **When are you open?**. Expect
   “Our fictional Cedar desk is open from 9 am to 5 pm.” and
   **Source: Cedar reception hours (v1)**. For Kiswahili, choose it under
   **Language** and ask **Mnafungua lini?**; the answer and citation are
   presented in their configured language.
3. Click **Ask a human agent**. “Waiting for a human agent” is not an
   assignment. Open <http://127.0.0.1:4184/inbox> in the agent profile,
   sign in with the terminal’s **Synthetic sign-in code**, select the
   `local_handoff` conversation, choose **Accept conversation**, then send
   a reply. Stop the timer when the visitor sees that reply labeled
   **Human support**. Never paste the code into host HTML.
4. **React:** run `npm ci --prefix examples/react --ignore-scripts`, then
   `node examples/react/serve.mjs`. At <http://127.0.0.1:4175/human>,
   ask the same question. The independent Cedar online-desk answer is
   **10 am to 6 pm**. This command enables only `local_handoff` and
   `local_react`; other apps stay in pure manual mode.
   An existing React site uses the local hook from `packages/react/index.mjs`
   with `http://127.0.0.1:4184/v1/widget.js?appId=local_react&dock=left`.
5. **Change or turn off:** edit a sibling copy of the private catalog,
   increment the changed entry’s version, then rename the copy over
   `knowledge.json`. To turn automated replies off for one app,
   restart with that ID removed from `CHAT_ASSISTANT_APPS`. An explicitly
   empty list selects no apps. Marking a single catalog entry `disabled`
   instead removes only its approved answer (human fallback remains).
   To restore pure manual mode for all apps, stop the inbox and restart
   with `CHAT_ASSISTANT=0 CHAT_KNOWLEDGE_FILE="$run/knowledge.json" CHAT_STATE_FILE="$run/state.json" node server/inbox/serve.mjs`.
   No host backend change. Verify a known question now receives only the
   agent's reply. The public config/origin pairs above are fixed local demos.

Approved text is retrieved from the local catalog and returned verbatim.
There is no connected inference service. Controlled failure/latency
substitutes are only used by tests. Keep live files, tokens and browser data
out of the source package. For [verification, rollback and cleanup](V2-VERIFY.md),
including backup boundaries, see the separate operator checklist.
