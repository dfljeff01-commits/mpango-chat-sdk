# Account help on a fictional SaaS (loopback only)

This fixture does not authenticate real people or touch business records. Start from the package root, using a new private temp directory for the inbox state:

```sh
CHAT_APPS_FILE="$PWD/examples/session/apps.json" CHAT_STATE_FILE="$TMPDIR/chat-support/state.json" node server/inbox/serve.mjs
CHAT_APPS_FILE="$PWD/examples/session/apps.json" node examples/session/serve.mjs
```

Use http://127.0.0.1:4197/saas/ and the synthetic sign-in buttons. Account page and Dashboard share each member's help thread. Anonymous support is a separate app; it does not import account history or contribute to it. Run the host with `SESSION_CHAT=0` to disable the embed entirely (the `?chat=off` demo link parameter has the same UI effect per visit). The agents sign in at the local inbox by reading the matching fixture code privately; no code goes into a host integration snippet. No product, order, billing or customer API is present.

## Host contract

- Configure a member-only app with its registered `memberOrigin`, and a distinct anonymous app if needed. The host server, not browser input, chooses the application shown for the confirmed, cookie-backed session. The fixture cookie is HttpOnly and path limited to `/saas`; its demo sign-in buttons are not real authentication.
- Embed the generated HTML snippet server-side. `data-mpango-session="/saas/chat-session"` opts into same-origin validation. That no-store endpoint returns only `{"ticket":"opaque UUID"}` or an error. The ticket stays in memory, is never a URL, and expires a few seconds after the last host check. It is tied to the current server session; logout, switching or expiry revoke it. The ticket is not a service key.
- The CHAT backend independently validates each member operation by POSTing `{"app":"registered app id"}` to the configured authority's fixed `/chat-verify` endpoint with `Authorization: HostSession <ticket>`. The authority verifies the still-live session and returns its server-owned `app`, `org` and `member`, or rejects it. CHAT verifies app/org and matches the member to the persisted help thread. Browser claims cannot choose a member.
- Dispatch `mpango:identity-changing` before starting a same-page identity transition; this removes the old frame and stops work synchronously. After updating the host's UI and its cookie-backed session, either reload or dispatch `mpango:identity-changed` for the same configured app. If the enterprise uses a different app ID, replace the embed on navigation. The subsequent verification rebuilds a fresh frame; drafts, rendered/unread state and in-flight responses do not migrate. A token change outside the current page requires refreshed host context. The case of an unavailable authority fails closed without using anonymous chat as a substitute.
- Only confirmed chats persist by exact application/organization/member keys. Guest and support-seat access remain separate. The host owns account expiry; CHAT does not extend the host login.

This uses single-process volatile authority sessions, loopback HTTP, fictional users, one local store, and manual customer support. It is not a production login design or proof of browser/identity-provider portability. Production adoption requires an approved host authentication and private server-to-server integration design, HTTPS/cookie review, and independent validation on that host.

## Anonymous entry on a host that supports changing identity

Do not keep using an unscoped visitor embed on a shared account device. The demo configures a **separate** anonymous app with `guestOrigin` for that host; other anonymous-only hosts stay unchanged. The SDK gets an opaque short ticket from same-origin `/saas/guest-session` and CHAT validates it at the configured `/chat-guest-verify`. Its returned scope is anonymous, not a member ID or a login. A host identity change retires the prior guest context on the server and tears down the old frame; an expired member session also invalidates its former guest context. The new frame never restores the prior context's draft, retry or transcript. Reload in an unchanged context still restores the normal anonymous thread. Only this app and origin's old anonymous browser entries are retired, not host storage or other applications. Already saved messages remain in the old support history under its normal seat permissions; accepted old messages are not copied to a new visitor. A late result is never shown in the new context.

### Connect this same synthetic host to a managed application

Keep the existing CHAT service, with `CHAT_SETUP=1`, a private `CHAT_STATE_FILE` and, if using a newly onboarded shop, `CHAT_ONBOARD=1`. Set up a signed-in application in that shop at `http://127.0.0.1:4197`, choose a seat, and enable it. With a fictional shop `spruce` and app `spruce_help`, run from the package root:

```sh
SESSION_MANAGED_SHOP=spruce:spruce_help:en node examples/session/serve.mjs
```

On PowerShell: `$env:SESSION_MANAGED_SHOP='spruce:spruce_help:en'; node examples/session/serve.mjs`. The names “Linden / Lee” and “Linden / River” are the demo's two pretend accounts; the host maps them to the configured shop without consulting a browser-supplied member or app ID. Optionally set `SESSION_SECOND_SHOP=willow:willow_help:en` for the second shop's “Rowan / Lee” account. No server credential is needed in either snippet; the demo emits the same public HTML/React settings as Setup. The optional anonymous demo at `/saas/guest` still uses the frozen fixture, so supply the original `CHAT_APPS_FILE` to both processes if you want to run that additional lane. Without the managed variables, the existing V2.5 demo is unchanged.

For a server-rendered host, tear down the previous embed before processing sign-out or a switch and render the snippet only for the confirmed account. For in-place account changes, notify `mpango:identity-changing` before switching and `mpango:identity-changed` only after the host session is established; a React host may instead unmount and remount the hook. An unavailable identity service leaves account help unavailable, not anonymous. The existing host help remains the fallback. This is a loopback-only teaching example, not production authentication.

### Opt in to local self-help for a signed-in application

The default is manual reception. In the fictional shop’s Setup card, open
**Manage signed-in self-help**. Save a private English/Kiswahili question pair
with a fictional answer and source for each language, publish the draft, then
choose **Enable signed-in self-help**. Keep the application itself enabled.
This setting belongs only to this application and does not bypass host sign-in.

Without a support seat online, sign in to the host and ask the published
question. Select the matching language in the widget. The reply is labelled
as automated, with its published source and version. Try a different question:
when there is no reliable match, the widget says so and lets the member ask
again. This does not put them in a queue. The separate human request is still
explicit. A reload does not answer the same saved message again.

Withdraw an entry to stop showing the superseded answer on refresh; new questions
cannot use drafts or withdrawn content. Disable signed-in self-help in the same
card to return to ordinary manual reception. Try two fictional accounts,
including sign-out or the fixture’s expiry button: a late answer must not reach
the next account. The host’s own pages and form remain available.

## V5: walk through signed-in operation help

In the fictional signed-in app, enable signed-in self-help explicitly. In
Manage signed-in self-help, draft and publish these sample rows. No sample is
published by default, and no sample describes a real ERP screen.

| Field | English | Kiswahili |
| --- | --- | --- |
| Balance question | Where do I find balance information? | Ninaweza kupata wapi taarifa za salio? |
| Balance alias | How do I find the balance guide? | Ninawezaje kupata mwongozo wa salio? |
| Balance answer | In this fictional exercise, ask your administrator where the balance guide is kept. No balance is looked up here. | Katika zoezi hili la kubuni, muulize msimamizi mwongozo wa salio ulipo. Salio halisi haliangaliwi hapa. |
| Source | Fictional balance guide | Mwongozo wa salio wa kubuni |
| Order question | Where do I find order records? | Ninaweza kupata wapi rekodi za maagizo? |
| Order alias | How do I find the order list? | Ninawezaje kuona maagizo? |
| Order answer | In this fictional exercise, ask your administrator where order records are kept. | Katika zoezi hili la kubuni, muulize msimamizi wako rekodi za maagizo zilipo. |
| Source | Fictional order guide | Mwongozo wa maagizo wa kubuni |

Try the aliases, then try “Balances” / “Salio” (clarify), “How much
does Sample Shop owe?” / “Salio ni kiasi gani?” (no business data), and a
question with no published match (no reliable answer). Two published matches
also ask for clarification. An answer with a source has two feedback choices.
No selection means no feedback. Selecting **Still need help** records feedback
for that answer only; it does not assign an agent or create a request.

Local retrieval compares normalized text and explicitly published aliases
inside the current app and language. The offline selector receives an opaque
slot for an unambiguous match, not the question, source text, account, or
business data. The test adapter can hold, reject, or return the slot. The
service checks current authorization and publication before showing a sourced
reply. No external provider, real model, ERP read, action execution, message
delivery, or billing is connected or verified.

## V5: request a callback without contacting anyone

With self-help enabled in the signed-in sample app, open **Request a callback**.
Enter a short fictional issue summary. Choose **Phone** and a fictional phone
number, or **In person** and a fictional meeting place. No information is
prefilled. Consent and confirmation are both required. Use **Cancel** to erase
an unsubmitted draft; switching away from the signed-in identity clears the
draft, too. The operation does not copy the transcript, queue a live agent,
open a trial inquiry, send anything, or make a call.

Only a saved request has a **Callback receipt**. If the response is lost,
retry the same request to recover the same receipt. Opening the form again in
the same conversation reads back accepted receipts, even after a reload.
Do not use real contact details. The local state file holds only the confirmed
summary and necessary contact detail, accessible to the service. Contact
details are not in chat transcripts, inbox projections, receipts, or model input.
This step does not yet give agents a follow-up work queue.

### Agent callback work list

Sign in with a synthetic seat for the callback's shop and app, and open
**Callback work list**. The filters cover shop, application, status, and
owner. A seat allowed on the application can claim an unowned callback. Only
the current owner can see the summary, reveal contact details on demand,
transfer it to another eligible seat, or record an outcome. After a seat
loses app access it no longer has the case; eligible staff can reclaim a case
whose former owner lost access. The case is separate from the live inbox
and does not require a chat reply.

Log **Not reached** for an unsuccessful attempt, **Contacted** for actual
contact, and then **Resolved** when appropriate. An archive reason is not a
contact outcome. A stale concurrent edit is rejected and the current record
is read back. This demo never places a call or sends a message.

### Shop administrator: self-help insights

Open **Self-help insights** in Setup. Select all signed-in apps or one
permitted app and inclusive UTC dates. A question is a distinct accepted
signed-in self-help message, not a refresh. Answer coverage is sourced
automatic answers divided by eligible questions. Explicit resolution is
positive feedback divided by sourced automatic answers. Negative or absent
feedback, missing evidence, and unsupported business-data requests are
separate. Only dated telemetry is included; historical messages without
timestamps are not guessed or backfilled. A late feedback change after the
selected period does not rewrite the earlier report.

Callback requests are counted by consent date. Actual contact and manual
resolution count distinct requests with the explicit event in the period,
even when consent happened earlier. The current outstanding total spans all
dates. Staff contact or archive does not alter automatic-answer results.
Theme totals use fixed buckets, not question text; the report contains no
customer identifiers, contact details, or transcript. Create and publish
any new guidance through the existing draft and review workflow.
