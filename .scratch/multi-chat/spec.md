# Spec: multi-chat — a switchable list of conversations

Status: done — implemented, with the stored-list cap settled at 100 entries

This records the decisions taken in discussion, the testing that settled the
deletion question, and what was found while building.

## Problem

Pressing **New chat** already starts a genuinely separate conversation, and the
old one is neither deleted nor overwritten. But there is no way to get back to
it: the only handle on a past conversation is its URL, and nothing shows you
what URLs exist. So conversations are effectively lost the moment you start a
new one.

## What already exists

Worth stating plainly, because it is most of the feature:

- eve sessions are durable and URL-addressed. `/s/[sessionId]` replays a
  transcript and resumes an in-flight turn.
- **New chat** navigates to the sessionless `/s`; it does not reset or delete
  the previous session, which remains available at its own URL.
- The first message creates the session, after which the browser URL is
  replaced with `/s/{sessionId}` without remounting the stream.

The gap is **discovery**, not storage or routing.

## The constraint that shapes everything

eve exposes no endpoint that lists sessions. The complete HTTP surface is
health, info, create, follow-up, cancel, clear, compact, reset, and stream.
There is no "list my sessions", so the client has to remember which session IDs
exist.

Combined with the fact that the app has no authentication — the auth walk ends
in `none()` — there is also no notion of *whose* chats are whose. A server-side
list would therefore be a list of every visitor's conversations, strangers
included. Adding a real chat list "properly" means adding login first.

## Decisions

**Storage: browser `localStorage`.** The index of chats lives in the visitor's
own browser. No auth, no database. Accepted consequences: the list does not
follow you to another device, it is lost if site data is cleared, and each
visitor sees only their own. Note the conversations themselves remain
server-side — a lost list loses the links, not the transcripts.

**Titles: the first user message, truncated** to roughly 40 characters. No model
call, no latency, no cost. For a maths tutor the first message is usually the
problem itself, so it identifies the chat well. Accepted weakness: an opener
like "can you help me" yields a useless label.

**Layout: a persistent left sidebar**, collapsing to a drawer on narrow screens.
One click to switch. This is the largest piece of work in the feature — the app
is currently a single centred column, so the page shell has to be restructured
and a responsive breakpoint introduced.

**Deleting: remove from the list, retire the session, and say so honestly.**
Deleting removes the row and calls `POST /eve/v1/session/:sessionId/reset`. It
does **not** erase the conversation — see the testing section below, which
establishes that no such capability exists on this stack. The UI must therefore
not use language implying erasure. Wording along the lines of "Removed. This
conversation is retired and can no longer be continued, but its data is
retained by the hosting platform" states what actually happens.

A local-only destructive variant was considered and rejected: it would make the
same button mean two different things depending on environment, which is the
kind of discrepancy that gets forgotten and then misreported to a user, and it
would require writing into the workflow store while its world is running.

**Listing: only once the first message is sent.** Clicking New chat shows an
empty conversation but adds no row. This matches eve's model, where no session
exists until the first message, so there is nothing to link to before then. It
also keeps the sidebar free of empty stubs and gives the title something to
derive from.

**Switching mid-reply: let the turn keep running.** Leaving a chat while the
agent is answering does not cancel it; returning rejoins the turn in flight.
eve's streams are durable and reconnect from a cursor, so this is close to free.
It also means you can ask something else while a long integral finishes.

## Settled by testing: `reset` does not delete

Tested against a local `eve dev` server by creating a session containing a
unique canary string, resetting it, then inspecting both the API and disk.

| | Before reset | After reset |
| --- | --- | --- |
| Event files on disk for the session | 24 | **35** |
| Canary present on disk | yes | **yes** |
| `GET /stream?startIndex=0` | replays | **still replays in full, canary included** |
| `POST` a follow-up message | accepted | `409 session_not_active` |

Reset **appends** retirement events rather than removing anything — the file
count went up. All it does is stop new turns. Its response, `{"ok":true,
"status":"reset"}`, reads like a deletion and is not one. A second reset returns
`no_active_session`.

### The transcript lives in four places

Purging the canary by hand required removing all of:

1. `.eve/.workflow-data/events/*` — 24 files, later 35
2. `.eve/.workflow-data/runs/<sessionId>.json`
3. `.eve/traces/v1/<traceId>/segments/*.otlp.json` — three telemetry files

Deleting the event files alone was **not** sufficient. The traces are the
awkward part: they are keyed by trace ID, not session ID, so a conversation's
telemetry cannot be located from its session ID without a lookup. Any deletion
routine that forgets telemetry leaves the whole conversation in observability
data.

### There is no deletion capability on the deployed stack

- eve exposes no delete/purge endpoint. The HTTP surface is health, info,
  create, follow-up, cancel, clear, compact, reset, stream.
- eve's own security model states the operator is responsible for "retention
  settings, and deletion controls" — i.e. eve does not provide them.
- Vercel deployments use **Vercel Workflow** for run state, which is fully
  managed: no filesystem and no documented delete API. Workflow's own docs say
  retention is not configurable by default and a custom period requires
  contacting support. A public community question asking exactly this received
  no answer.
- Searching the installed `eve` dist and `@workflow/*` packages found no
  run-deletion primitive. `deleteSession`/`deleteTurn` do exist but belong to
  `ContextAgentTraceStateStore`, which manages OpenTelemetry span bookkeeping,
  not transcripts.

**Consequence:** genuinely destructive deletion is not achievable in production
without either self-hosting onto a Workflow world you control, or an arrangement
with Vercel about retention. Locally it is achievable by deleting files, which
is what the rejected local-only variant would have relied on.

## Settled while building

**The stored-list cap is 100 entries, dropping the oldest.** `localStorage` is
small and fails silently when full, so the list is bounded rather than left to
grow. Writes are wrapped, so a quota error or a browser refusing site data
degrades to "no list" rather than surfacing an error in the chat.

**A chat is only indexed if it was started in this browser.** Opening someone
else's shared `/s/<id>` link does not silently add it to your list.

**Deleting the chat you are viewing moves you to a fresh one**, since staying on
a retired conversation would show a chat that can no longer be continued.
Testing found that the obvious check for "am I viewing this chat?" is not
sufficient: a chat started in the current tab has its path set by
`history.replaceState` rather than a route change, so the page component's
`sessionId` stays undefined, and `agent.session` can be unset after a failed
turn. The check therefore compares the URL as well.

## Risks and notes

- **`localStorage` can throw, not merely return empty.** Private windows,
  cleared site data, and browsers set to block site data all behave differently;
  some accessors throw outright. Every read and write needs a `try`/`catch`, and
  the sidebar must render correctly with no stored value at all.
- **The sidebar is the expensive part.** The list logic is small; the responsive
  layout restructure is not. If the feature needs to be cut down, a dropdown
  next to New chat delivers most of the value for much less work.
- **Per-chat streaming indicators were considered and left out.** Showing which
  chats are still generating would be the nicer experience, but it requires the
  sidebar to track per-chat stream state rather than render a static list. Worth
  revisiting once the list itself works.
- **This is a convenience feature, not a capability.** It makes the app feel
  finished; it does not change what the agent can do. The file-upload feature
  discussed alongside it would, and it needs a vision-capable model — the
  current `zai/glm-5.2` is text-only.
