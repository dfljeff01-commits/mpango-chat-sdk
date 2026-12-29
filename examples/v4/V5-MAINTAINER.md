# Maintainer checklist: V5 rehearsal and Windows final review

This is a loopback rehearsal, not a production or real-customer release.
Keep the [V4 entry](START-HERE.md) and [historic package checks](MAINTAINER.md)
unchanged. The original help panel must remain accessible.

- Use Node.js 24 and a local Chromium executable. Install locked React
  dependencies in the unpacked candidate and historic package copies.
- For the signed-in fixture, set `CHAT_SETUP=1`, `CHAT_ONBOARD=1`,
  `CHAT_STATE_FILE` to a new private absolute path, and `CHAT_APPS_FILE` to the
  packaged `examples/session/apps.json`. Start `node server/inbox/serve.mjs`.
  Go to local port 4184 `/onboard`, create a fictional shop `kijani` and two
  seats, and use the private setup code to set up a signed-in app with slug
  `help` at `http://127.0.0.1:4197`. Choose primary and relief and enable
  the app. Use separate browser contexts for each actor.
- In a second terminal set `SESSION_MANAGED_SHOP=kijani:kijani_help:en` and
  run `node examples/session/serve.mjs`. Open the fixture at port 4197
  `/saas/` for HTML or `/saas/?view=react` for React. Switch accounts and
  sign out. Check the old help and saving before and after removal. Record
  requests from the outgoing frame separately from any started by the
  replacement page. The [one-page guide](V5-QUICKSTART.md) gives the flow.
- Run `node ./examples/v4/verify.mjs` using the five independently built
  original packages and `CHROMIUM_PATH` exactly as described in the V4
  maintainer guide. Do not skip or narrow the old tests.
- Separately archive Git commit `59abcd469dd4e205bae884c3b055b26f6762e512`
  and invoke that checkout's own `node examples/handoff/pack.mjs NEW_DIR`.
  Use a separate absolute directory (spaces supported). Do not use the V5
  packer to create the V4 reference. Set `MPANGO_V4_PACKAGE` to that directory
  and run `node --test tests/delivery/v5-rollback.mjs` from the V5 package.
  The separate check verifies the 121 original file hashes before use.
  It does not change the original full runner's inputs.
- Pause writes and stop V4. Copy its private state to a read-only backup.
  Upgrade only a copy. Before reversing, stop V5 and archive its state
  separately, preserving callback consent, ownership and outcomes. Use
  only a copy of the original backup to run V4. Never feed V5 state to V4.
  Compare the original backup bytes and the restored legacy conversation
  history, and verify the isolated V5 archive separately. Keep all private
  state and codes outside the shareable package and reports.

CTO: run both checks in native Windows, plus the English and Kiswahili
manual paths, and record initial results separately from retries. The offline
selector is deterministic local matching, not evidence of real model quality.
A real login host, a real first-time operator's timing, real contacts, production
readiness and the separate WEB × CHAT coexistence issue remain unverified by
this package. A rehearsal PASS is not permission to deploy.
