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
