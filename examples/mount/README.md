# V2.5 local host rehearsal

Use only fictional IDs and data on explicit `http://127.0.0.1:PORT`
origins. This is not a tenant provisioning or public hosting service.
The old samples remain available without an app file.

Copy the sample apps and knowledge into a dedicated private directory:
```sh
lab=$(mktemp -d)
cp examples/mount/apps.json examples/mount/knowledge.json "$lab/"
chmod 600 "$lab/"*.json
export CHAT_APPS_FILE="$lab/apps.json"
export CHAT_STATE_FILE="$lab/state.json"
export CHAT_KNOWLEDGE_FILE="$lab/knowledge.json"
export CHAT_ASSISTANT=1
node server/inbox/serve.mjs
```

Each new app has a stable `id`, fictional company `org`, display `title`,
initial `locale` (`en`/`sw`), boolean `enabled` and `assistant`,
`parents` (allowed exact origins), `team` (synthetic seat IDs in the same
company) and `knowledgeScope`. App configuration is validated at process
startup. Save edits then restart the inbox with the same state file.
Never reuse an old app ID for a different business. Disabling blocks new
sessions and writes while keeping history. An open chat shows an unavailable
notice and resumes after re-enabling on the same registered origin.
Assistant replies require the global flag, the app flag and a single
published row matching app, company, language and `knowledgeScope:` ID prefix.
The knowledge file can still be updated atomically without restarting.

Print the public HTML snippet and React URL with
`node server/inbox/embed.mjs bracken_counter` (or your custom app ID).
HTML uses just the script, with no npm or app backend change. In React,
pass the URL to `useMpangoChat` from `packages/react/index.mjs`; do not
mount both integrations on one page. Never put a sign-in code in a snippet.
For the local synthetic inbox only, the operator can retrieve an individual
seat code without reading logs:
`node examples/mount/access.mjs "$CHAT_STATE_FILE" bracken-counter`.
Sign in separately at <http://127.0.0.1:4184/inbox>.

For the fictional-host rehearsal, inherit the same config path in the
host shell. Install React demo dependencies with
`npm ci --prefix examples/react --ignore-scripts`, then
`node examples/mount/serve.mjs`. Bracken HTML is on **4191**, Bracken React
on **4192**, and Tilia HTML on **4193**. The Bracken desks have separate
receiving seats; Tilia alone answers the published sample question.
The hosts keep **Existing contact** regardless of integration.
Try `/without-chat` to remove it and verify keyboard navigation and Save.
For a real existing host, remove only the embed or React hook and verify
the original contact route still works.

Stop the host and inbox processes, exit the temporary browser sessions,
and delete only the dedicated rehearsal directory. No real site, ERP,
provider or production login is used. Tests use the same local packer:
add `tests/delivery/*.test.mjs` to the existing full verification command.
