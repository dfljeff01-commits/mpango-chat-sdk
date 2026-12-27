# Local trial-inquiry rehearsal

This fictional product overview is not the company website. Start two local
processes from the package root, with only local ports 4184, 4195 and 4196.

```sh
lab=$(mktemp -d)
export CHAT_APPS_FILE="$PWD/examples/trial/apps.json"
export CHAT_STATE_FILE="$lab/state.json"
node server/inbox/serve.mjs
# In another shell, set the same CHAT_APPS_FILE, then:
node examples/trial/serve.mjs
```

Open <http://127.0.0.1:4195/>. Switch to chat, or keep the original contact
entry. The two entries are never shown together. Read the overview and ask a
question, request a human, or open **Ask about a trial**. Choose a topic,
review the data and purpose, then cancel or explicitly confirm. In the widget,
choose English or Kiswahili; text already sent is not translated. Only the
topic, registered source and associated chat are shared with the app's local
team. No name, email, phone number, duration guarantee or external message.
The existing form remains a separate host-owned action.

Use a separate profile for the local inbox and the synthetic
`orchard-trials` seat. Retrieve its demo code privately with
`node examples/mount/access.mjs "$CHAT_STATE_FILE" orchard-trials`.
A received inquiry is not an acceptance. Accept the linked conversation,
reply, then choose **Mark followed up**. This only updates the synthetic local
record. Use a separate Juniper seat at 4196 to verify normal routing.
If confirmation is interrupted, retry the same request; the widget preserves
that request ID for the current session. The service records one inquiry per
conversation and one follow-up marker. Start a new conversation for a new
inquiry. Stop both processes and remove only the dedicated temporary lab.
