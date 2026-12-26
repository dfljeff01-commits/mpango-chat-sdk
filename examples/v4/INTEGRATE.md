# Host developer: integrate, verify, and remove

**Independent HTML.** Paste the generated script before the closing
`</body>` in the practice page. Origin matching uses scheme, host and port,
not a path. The original form, navigation and support link must still work.
Use a new isolated local file, not the public website.

**React.** Use the generated settings with `useMpangoChat` as shown in the
[existing React guide](../v3/INTEGRATE.md) and the
[loopback SaaS example](../session/README.md). Unmount the hook to remove it.
Avoid running two copies of the widget for an account.

**Signed-in help.** The snippet is not an authentication integration.
Configure a distinct **Signed-in account help** app; implement the fixed
same-origin `/saas/chat-session` and backend `/chat-verify` contract before
enabling. The host establishes the current member and revokes on expiry or
sign-out, never via browser-supplied member identifiers. Hand CHAT only a
short-lived opaque ticket. Lift no long-term credentials into the page.
Tear down the old chat before account changes and remount after confirming
the new identity. Keep anonymous channels separate and avoid hidden anonymous
fallback. The sample uses fictional identities and manual reception only.

If the widget is unavailable, verify the exact origin and app setting first,
then check the local member service. Keep the existing fallback visible.
After disabling and removing the HTML embed or React hook, retest the host's
login, navigation, save and existing help. [Maintainer steps](MAINTAINER.md)
cover state backups and rollback.
