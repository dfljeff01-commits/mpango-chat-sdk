# Host developer: integrate, verify, and remove

Ask the shop administrator to open the correct app in **Setup** and choose
**Generate HTML instructions** or **Generate React instructions**. Copy or
download the dated instructions. Check the app ID, registered origin, and
enabled/preview status before installing. Reread the current settings and
regenerate whenever the address or availability changes; a downloaded file
is a snapshot, not a live status page.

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

**Fixed host controls.** Human chat's default/right dock leaves a bottom
action lane before loading, during retry, and after chat is collapsed. An
explicit left dock uses the other corner (plain HTML: add `dock=left` to the
script URL; React: use the same query option). A published managed brand can
choose the final dock. Check both states on your exact page at mobile and
desktop widths. The reserved lane protects ordinary low bottom-right actions;
it does not detect larger or higher fixed host toolbars. Select the other
dock if the host has those controls. Test three actions with real input:
click the original Save while loading, click it again after closing chat,
and open chat again. Make sure a loading completion does not take focus from
an active input. Keep the original support fallback.

**An exclusive host modal.** Keep the React hook mounted with the same script
URL while opening an ordinary host support dialog. The CHAT launcher is
deliberately at z-index 2147483000; a host dialog needing exclusive mouse and
keyboard interaction must place its own backdrop and content above this layer
in the same root stacking context (for example 2147483001 and 2147483002).
Apply that override only to the host's exclusive support dialog instance:
keep the shared dialog component's default layering and other dialogs'
behavior. Do not globally change CHAT's default layer, hide its launcher,
destroy the widget, or switch its docking to work around overlapping controls.

For a local host integration regression, first click the original overlap
coordinate with the ordinary dialog open and observe which surface receives
the click. Repeat with the instance-specific layering at 1280×844, 390×844,
and 320×640. Confirm only the host modal responds, its input, send, language
switch and close work, and after closing there is exactly one CHAT entry.
Check an existing synthetic visitor's human reply before/after the dialog,
language switch and page refresh, and that the normal host form submits once
at each width. Stop the local CHAT service and verify the host modal and form
still work; restart CHAT and refresh to confirm exactly one entry. Also
check an unrelated ordinary dialog keeps its original default layering.
This is a local compatibility check, not a host deployment or production
identity integration.
