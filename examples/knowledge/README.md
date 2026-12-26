# Local bilingual knowledge catalog

The assistant is off unless the inbox process is started with
`CHAT_KNOWLEDGE_FILE`. This stage supplies the server catalog and a visitor
conversation lookup, not an automatic reply or a new chat control. Manual
support and the standalone simulation remain available with no configuration.

## Configure and publish (fictional data only)

1. Copy `examples/knowledge/sample.json` into a private directory outside the
   checkout. Restrict write access to the local operator. Do not put the
   live configuration under a public web root. Keep a known-good copy.
2. Run `CHAT_KNOWLEDGE_FILE=/absolute/path/to/knowledge.json node server/inbox/serve.mjs`.
   To persist conversation sessions through a restart, keep using the same
   private `CHAT_STATE_FILE` as in the handoff demo. Neither file is a static
   asset or part of a newly built package.
3. Edit a temporary sibling of the config, then atomically rename it over the
   configured path. Each lookup reads that snapshot; no restart and no host
   embed change are needed. New entries can start as `draft`. Set
   `published` to make an entry visible. To revise, keep the entry ID, update
   the answer and source, and increment the version. Set `disabled` to stop
   serving it. To roll back, atomically replace the active file with the
   known-good copy. Restart without `CHAT_KNOWLEDGE_FILE` to turn it off.

The schema is `{ "schema": 1, "entries": [...] }`. Each row has a unique
`id`, `org`, `app`, `language` (`en` or `sw`), `question`, `answer`,
`source` (a human-readable citation), integer `version` starting at 1,
and `status` (`draft`, `published`, or `disabled`). Keep the operator
file under 128 KiB and at most 500 entries. Malformed or unreadable snapshots
provide no answer; they do not interrupt manual chat. The schema is local and
the operator maintains backups; it is not a hosted admin or audit service.

## Query and verify

A confirmed visitor session can POST `{ "language": "en", "question":
"When are you open?" }` to its own `/api/conversation/:id/knowledge`
on the local service, with the existing guest bearer and origin rules.
The service takes the company and app from that session's stored conversation,
not from the request body. One exact normalized match (case, whitespace, final
question punctuation) in the requested language returns just that entry's
answer, ID, language, source and version. A missing translation, missing item
or two published matches returns `no_answer`, never another app's answer.
The entry is treated as literal data and not sent as a chat message. There is
no catalog listing or fallback language.

From the package root run `node --test tests/inbox/knowledge.test.mjs`.
This verifies offline lookup behavior and the local service with three
app contexts, config changes, restart, and manual support with the assistant off.
Use synthetic sessions only, with nothing else on port 4184.

## Try automated answers in the chat

To enable the optional assistant for the local inbox, set **both**
`CHAT_ASSISTANT=1` and `CHAT_KNOWLEDGE_FILE=/absolute/path/to/knowledge.json`
when launching it. Without both, chat stays in manual mode. For a local
rollout, also set `CHAT_ASSISTANT_APPS` to a comma-separated list of app IDs.
Apps outside that list stay in manual mode. An explicit empty list selects
none; omitting the variable preserves all-app demo behavior. To try the three
topics in the fixture, open the Cedar HTML shop on port 4183, choose English
or Kiswahili, and ask about hours, delivery or returns. Each entry can include
an optional `aliases` array (up to 20 strings) for common alternative wording.
Only one published match in the conversation's app and language can be used.
The original exact lookup described above is still available without
automatic chat replies when only the catalog path is set.

Automatic answers use the approved text verbatim and show the source and
version. No model or external service is called. The service's replaceable
selector can choose only an ID from a unique eligible entry; an unknown ID,
empty result, unavailability or timeout never creates a new answer. When
there is no reliable answer, **Ask a human agent** requests manual handling
in the same thread and keeps the original question. Assistant output and
agent replies are labeled separately and language changes do not translate
or modify the transcript. Support replies are not promised by a fallback.

Run `node --test --test-concurrency=1 tests/inbox/*.test.mjs` for local service
and selector tests, and the packaged browser suite for the full user flow.

Visitors can request a person before sending any message, or later without
restarting the conversation. **Waiting for a human agent** means the request
is recorded, not that anyone is online. The status changes only when an agent
accepts the conversation. The inbox retains the reason (visitor requested or
agent took over) and the original transcript. While waiting or assigned, the
service will not save a late automatic answer. Refreshing, restarting with the
same state file, or transferring to another agent does not re-enable it.
A new conversation follows its own settings. These are local single-process
semantics; they do not claim external staffing or delivery.
