# Local merchant setup

From the project package, the operator sets `CHAT_SETUP=1` and `CHAT_STATE_FILE` to an absolute file in a new private directory, then runs `node server/inbox/serve.mjs`. Stop before backing up that state. Use the same setup flag and state path when restarting. Authenticated administrators sign in again after restart; apps, availability, agent codes and history are preserved. This local scenario pre-creates Alder and Willow with different admins and receiving groups.

The operator privately distributes each role's own fictional code using `node examples/setup/access.mjs PRIVATE_STATE_FILE admin alder` or `node examples/setup/access.mjs PRIVATE_STATE_FILE seat alder-care`. Willow uses `willow` and `willow-care`; the second Alder group is `alder-orders`. Do not put a code or state file in a site, commit or support message.

1. Merchant: open http://127.0.0.1:4184/setup and sign in. Enter an app name, a short ID and an exact local origin such as `http://127.0.0.1:4201`. Choose your receiving group and English or Kiswahili. **Create preview** shows the public code without accepting visitors yet. Check the site origin, group and language, then enable.
2. For a fictional host, prepare empty text files outside the package. Install the existing locked React demo dependencies with `npm ci --prefix examples/react --ignore-scripts` if testing React. Run `node examples/setup/host.mjs HTML_PASTE_FILE REACT_PASTE_FILE SECOND_HTML_PASTE_FILE` with separate file paths for ports 4201, 4202 and 4203 respectively. Paste only the matching snippet into each host file and reload its page. In your own React application, import the provided hook in a mounted component before calling the generated snippet. Don't include both snippets on one page.
3. Visitor opens chat and sends a synthetic question. The chosen seat signs in separately at http://127.0.0.1:4184/inbox, accepts, and replies. Review which group received it. No real company or external service participates.
4. Disable from setup and check that the host's original form still saves. If origin does not match, check the port and remove any path or final slash; create a preview with the correct origin if you registered the wrong one. Re-enable and reload using the same snippet.

## Preview, publish, or restore a brand

1. In **Brand settings**, edit the application’s name, both welcome messages,
   theme color, and left/right position. Switch **Preview width** (Phone or
   Desktop) and **Preview in** without changing the host. The preview is
   an illustration; it does not open a chat or send any messages.
2. Choose **Save draft**. Visitors still see the last published version.
   Choose **Publish saved draft** when ready. Reload the existing host page to
   see the new name, welcome, theme, and dock. The HTML and React snippets stay
   the same. Changing the brand does not enable a disabled application.
3. **Version history** records the application, version, UTC time, fixture
   administrator, and changed fields for each publication. **Restore version N**
   publishes its settings as a new version; it does not remove any messages,
   move conversations to another group, or discard a separate saved draft.
   The local demo displays the last 50 published versions. For apps created
   before brand history, the original settings have no recorded author or time.

This is a local single-process rehearsal. There is one fixture administrator
identity per shop; publication here is not deployment to a real customer site.
The test covers long names/welcomes, both languages and widths, keyboard
navigation, host form behavior during failure/retry, reload, and restore.

## Read usage and act on a conversation

Open **Usage and work queue**, choose an application (or all your applications),
pick the inclusive **UTC** dates, then choose **Refresh usage**. The period
counts a conversation’s first visitor action, its first entry into the human
queue, the first confirmed trial inquiry, and the first agent follow-up mark.
Opening chat, previewing a trial request, retrying a saved action, transferring
or reopening an existing conversation does not create another event. After a
conversation ends, a visitor starting an actual new conversation can create
new events. **Event details** lists the type, timestamp, app and conversation
reference behind each total. Older conversations without a recorded timestamp
are not backdated.

The work queue reflects **now**, independently of the dates above. An ended
conversation leaves the active list without removing its historical events.
Choose **Open in agent inbox** to select a conversation after signing in as an
authorized agent. If a primary agent is already assigned, only the assigned
agent can reply or transfer. For a transfer rehearsal, select a different
authorized backup agent when creating an app. Administrator sign-in alone
does not grant access to messages. Refresh usage after taking an action.

A submitted trial inquiry is stored; acceptance is assignment to an agent.
An unread count covers visitor messages not yet displayed in the agent inbox.
A reply is saved in chat; **Latest reply shown in chat** requires a display
acknowledgment from the visitor widget, not proof a person read it. A
**Followed up** mark is the agent’s own action, not a delivery receipt or an
external contact. To rehearse trial inquiries, choose **Offer trial inquiries
in chat** when creating the application. Visitors get replies only in the
same site’s chat with their existing session; do not collect contact details
or assume a visitor who closed the page received anything. Nothing here is
billing, notification delivery, or a usage limit.

When switching shop administrators in the same tab, sign out first. The page
discards unsaved fields, brand edits, filters, and results on sign-out or session
expiry. Changes already saved remain in that shop: if a request was pending
when you left, sign in to that same shop and check whether the save completed
before retrying. An older response does not update the next shop's page.

Closing a chat is separate from resolving its trial inquiry. Check **Inquiry
view → Closed chat, inquiry pending** in the current queue, even if the dates
above exclude when the visitor submitted it. The assigned agent can review an
earlier reply and mark follow-up, transfer the inquiry to an authorized backup,
or archive it with a reason. No one sends a new reply in a closed chat. Leaving
the chat closed neither shows a reply to the visitor nor contacts them outside
this site. Archived inquiries have their own event in the dated detail and are
not counted as follow-ups. Older records remain pending if no completed
disposition was recorded; the page does not invent a handling time.

### Open and hand off a new rehearsal shop (V4)

Keep the private state file and enable both `CHAT_SETUP=1` and
`CHAT_ONBOARD=1` in the local service terminal. An operator gets the local
operator code via `node examples/setup/access.mjs PRIVATE_STATE_FILE operator`.
Open `http://127.0.0.1:4184/onboard`, enter an invented shop slug and two
different seat slugs, then privately hand each generated code to its role.
Clear the codes from the panel once shared. A shop administrator creates apps
with the administrator code; seats sign in separately to the inbox. The
existing two shops and their access are unchanged. This is not public signup.

On an app card choose **Edit routing and website**. Use the exact loopback
website address. Change the primary seat and optional relief seat without
changing the app's ID, snippet, brand or knowledge scope. Active work from the
outgoing primary or removed seats goes to the new primary, including closed
chats with pending trial inquiries. Reassignment is logged; earlier messages
keep the original author's identity. Removing a seat from both routing
fields removes its access to this application, not to any other assignment.
Already ended historical threads are retained. Changing website origins
doesn't move a visitor's old browser session to another site.

Check **Usage and work queue** before disabling. Disabling blocks new
chats; previously unassigned outstanding work goes to the primary seat, while
assigned work stays with its authorized owner. Re-enable to handle work
through the application again. Use independent private state copies for
rollback, never load updated onboarding state into an older service.

### Maintain a local bilingual knowledge pair (V4)

Each app starts with the local assistant off. Open **Manage local knowledge**,
enter a short unique entry ID and an English and Kiswahili question, verbatim
answer and source label. Add up to five aliases in each language, one per
line. Preview and **Save knowledge draft** are private. **Publish knowledge
draft** creates the next cited version. Enable the local assistant only for
the chosen app. To revise, select that entry and save a new draft before
publishing. Withdraw to stop using an entry, or restore an earlier version as
a new publication. Existing transcripts and citations are not rewritten.

The assistant matches a single published question or alias in the visitor's
language and current app. No match or conflicting matches produce a refusal
to guess and an option to ask a human. No external model is used. The agent
can take over from the separate automatic conversation list. Opening the
widget alone does not count. An actual automatic conversation counts as new,
not as waiting or unread in the human queue; explicit human request, direct
takeover or confirmed trial routes it to that queue once. If the assistant
is disabled, the next new question can go to human reception. No stale
automatic answer should arrive after publication changes, disabling or takeover.

### Add signed-in account help to an existing local SaaS

1. In Setup choose **Signed-in account help (manual only)** instead of **Anonymous website**. Enter the exact local SaaS origin (demo: `http://127.0.0.1:4197`) and your shop's receiving group. Create a preview. Signed-in help uses its own app ID and inbox work; no automatic answers, trial prompts, or merging with anonymous history. To offer both, create separate apps, and do not reuse an unscoped anonymous widget during account switching on a shared device.
2. **Host developer, not the shop administrator:** implement the server contract in [the SaaS example](../session/README.md) before enabling. The same-origin `GET /saas/chat-session` reads the host's current login and returns only a short-lived opaque ticket. The local CHAT service calls the registered site's `POST /chat-verify`; the host returns the server-owned app, organization, and member only if the session is still valid. Keep long-term credentials server-side. Browser input never selects the member. Notify the SDK before changing identity; an SPA must signal completion after the host has established the new session.
3. Only after that, copy the HTML snippet or use the React snippet on the host's signed-in pages. Enable the app and test one synthetic member asking, the assigned seat replying, sign-out, account change, and returning to the same account. The host's own login, forms, and fallback support should work without CHAT. Disable in Setup and remove the snippet (or unmount the React integration) to roll back; this does not remove the host's login or erase support history.
