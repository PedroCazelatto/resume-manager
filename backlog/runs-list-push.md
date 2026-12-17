---
title: Push the resume list and the run's progress over a WebSocket instead of polling
id: F53
version: next version
reported: 2026-11-21
---

## Problem

The resume list (the sidebar's cards and the home page, both fed by `ResumeListProvider` in `src/components/resume-list-provider.tsx`) asks `GET /api/runs` every 2 seconds on every page, all the time, even when nothing is being fetched, waiting or running. That is one request every 2 seconds per open tab, which floods the server console. The user reported it on 2026-11-21: "The app has a problem that it is reloading every second, with a lot of GETs to the '/api/runs'".

Each page that follows a running resume also holds an HTTP stream of its own (`GET /api/runs/[runId]/events`). Browsers allow at most 6 open HTTP/1.1 connections to one host, shared by all tabs, so a few open tabs can use them all up and stall every other request of the app.

## Behaviour

- Each tab of the app opens one WebSocket to the app's server. It carries everything that changes while the tab is open: the selected profile's resume list and the progress of the run the page follows. The browser never polls.
- The list is sent once when the socket opens, then again only when something in it changes: a run is queued, starts fetching, joins the run queue, starts, moves to another step, gets a context-size warning, finishes, fails, is cancelled or is removed, and a skill run (F63 (Decide implied skills on the home page, once per skill)) starts or ends. The running step's token progress doesn't change the list, so it sends no list.
- A page that follows a run (`useRun` in `src/components/use-run.tsx`) gets that run's events over the same socket, exactly the events `GET /api/runs/[runId]/events` sends today (waiting, started, step, progress, warning, done, failed, cancelled, ended, …), so it shows what it shows today.
- The sidebar's cards, the home page and the notifications of ended runs (F38 (Notify when a run ends)) are fed by the pushed lists. They show and tell what they do today, without waiting up to 2 seconds. A run that was waiting and ends while the tab is in the background is still told about.
- A list holds only the selected profile's runs (Art. III.7). After the user switches the profile, the next list is the new profile's.
- If the socket drops (the app restarted, the computer slept), the browser opens it again by itself after 2 seconds, and a page following a run follows it again.
- A pushed list holds exactly what `GET /api/runs` answers today (the `Home` type in `src/app/home.ts`): never the posting's text (Art. III.4). `GET /api/runs` stays for anything that needs the list once.
- One socket per tab (the user's answer to open question 4, 2026-11-21: "Just leave one connection per tab for now"). WebSockets don't count against the browser's 6 HTTP connections per host.

## Acceptance criteria

- [ ] With an app page open and nothing being fetched, waiting or running, the server's console shows no `GET /api/runs` and no `GET /api/runs/[runId]/events` after the page has loaded.
- [ ] Queuing, starting, a step changing, finishing, failing, cancelling and removing a run each update the sidebar's cards and the home page, with no polling request from the page.
- [ ] A page that follows a running resume shows its steps, token progress, warnings and end as today, over the socket.
- [ ] The running step's token progress sends no list (registry test).
- [ ] Another profile's runs never reach a socket (registry test), and switching the profile shows the new profile's runs.
- [ ] A WebSocket opened from any other origin than the app's own page is refused (unit test of the origin check).
- [ ] Restarting the app: an open page connects again by itself, shows the list, and follows its run again.
- [ ] `npm run dev` and `npm run start` still start the app on `127.0.0.1` only, with hot reload in dev (checked by the user, Art. IX.7).
- [ ] A notification still comes when a run ends while the tab is in the background, a run that waited in the queue included (checked by the user by hand; the assistant doesn't run the app, Art. IX.7).
- [ ] The registry's change notification and the socket's message parsing have unit tests. `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks. Any decision in `decisions.md` that names the 2-second refresh names the pushed list instead.

## Technical notes

- **Custom server.** Next.js route handlers can't accept WebSockets (`node_modules/next/dist/docs/01-app/02-guides/backend-for-frontend.md`), so the app runs behind a custom server (`node_modules/next/dist/docs/01-app/02-guides/custom-server.md`; read it first, this Next.js version differs from older ones). A new `server.ts` at the repository root creates an `http` server bound to `127.0.0.1` (Art. III.6), with the port from `PORT` (default 3000), hands every request to `next({ dev, hostname: "127.0.0.1", port }).getRequestHandler()`, and handles the `upgrade` event: the app's socket path (for example `/api/live`) goes to the WebSocket server, every other upgrade to Next's `getUpgradeHandler()`, which hot reload needs in dev (`/_next/hmr`).
- `server.ts` isn't bundled by Next.js: Node runs it directly (Node 26 strips TypeScript types itself), so it imports only `next`, `ws` and Node modules, never `@/…` paths.
- npm scripts: `dev` becomes `NEXT_TELEMETRY_DISABLED=1 node server.ts`, `start` becomes `NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 node server.ts`; `build` stays `next build`. The commands the user types don't change. Check that `.env` is still read (Next loads it when the app is prepared; `PORT` must come from the environment).
- **Dependency:** `ws` (and `@types/ws`), the standard WebSocket server for Node. Node has a WebSocket client but no server. Reason: the user chose WebSocket (2026-12-17) (Art. IX.4).
- **Reaching the registry.** The registry lives inside Next's bundle, kept on `globalThis.resumeRuns` (`src/composition/runs.ts`). `server.ts` can't import it. Put a small hook on `globalThis` from inside the bundle (for example from `src/instrumentation.ts`, whose `register()` runs once when the server starts; check its doc in `node_modules/next/dist/docs/`) that `server.ts` calls for each socket: it gets the request's cookie header and a `send` function, and answers how to stop. Whether the custom server and the bundle share `globalThis` in dev and in production can only be seen with the app running: if the user's check shows they don't, stop and bring it back.
- **Origin check.** A browser lets any website open a WebSocket to `localhost`, and CORS doesn't apply, so the upgrade MUST be refused unless its `Origin` is the app's own (`http://127.0.0.1:<port>` or `http://localhost:<port>`). Otherwise any page could read the list. A pure function decides it, with tests.
- **Registry:** `createRunRegistry` in `src/use-cases/runs/registry.ts` keeps the runs in `let runs`, reassigned in many places (`work`, `fetchWork`, `add`, the archive and retry functions, …). Route every change through one place that tells the watchers. A list watcher is sent its profile's list only when it differs from the last one it was sent (compare the serialised lists), so progress events and changes that leave the list as it was send nothing. The run's events already reach `GET /api/runs/[runId]/events` through `runRegistry().follow(profile, runId, { event, close })`: the socket follows a run the same way. Expose both as registry methods that start watching and return how to stop. Tasks built later that add registry changes go through the same place.
- **Messages:** JSON, one per WebSocket message. The server sends `{ type: "list", … }` (the `Home` answer) and `{ type: "run", runId, event }`. The tab sends `{ type: "follow", runId }` and `{ type: "unfollow" }`. Parsing and checking the tab's messages is a pure function with tests.
- **Profile:** the socket resolves the profile from the cookie header when it opens, as `selectedProfile` in `src/app/http.ts` does from `cookies()`, which isn't available outside a request handled by Next. On `PROFILE_CHANGED` (`src/components/resume-list-provider.tsx`) the tab closes the socket and opens a new one.
- **Browser:** one shared client module opens the socket and holds the latest list. `ResumeListProvider` reads it; its `setInterval` and its `RUNS_CHANGED` listener go, and so does `RUNS_CHANGED` in `src/components/use-run.tsx` with everything that dispatches it: the server pushes the change itself. `refresh` stays only if something still needs a read on demand. `useRun` follows its run through the socket instead of `fetch("/api/runs/[runId]/events")`. The list keeps handing each new list to `tellEndedRuns` (`src/components/run-notifications.ts`).
- `src/app/api/runs/[runId]/events/route.ts` is removed once nothing uses it.
- Core stays pure (Art. V.3). Anything that can be a pure function (whether a list changed, the origin check, message parsing) goes in `src/domain/` or a pure module with tests. The socket code is in `server.ts`, `src/app/` and `src/components/`.
- No rule forbids a custom server: Art. V.2 asks only that the app run on the host through `npm run dev` and `npm run start`, on localhost. Constitution 17.2.0, proposed with this plan, names `server.ts` in Art. V.2 and the origin check in Art. III.6. It doesn't block this task, and this task's code doesn't wait for its commit.
- Art. V.4: the runs already live in memory (Art. IV.1), so the app already needs a long-lived process; the socket doesn't change that. Hosts without long-lived processes (serverless) would need another way to push, when a deployment target is chosen.

## Depends on

- F42 (Queue runs and track them on the server), F38 (Notify when a run ends), F55 (The sidebar lists the resumes as cards, and the main screen shows the selected one), F63 (Decide implied skills on the home page, once per skill) (implemented).

## Decisions

- Decided 2026-11-21 (the user): the list is pushed by the server ("Server push"), chosen over polling only while a run is open and over polling more slowly. No polling at all, and instant updates, also for runs started from another tab.
- Decided 2026-11-21 (the user): this is a backlog task of the next version, not an immediate fix ("Do not implement it now, create a backlog file and add it to the next-version feature list").
- Decided 2026-11-21 (the user): moved to the future version. Until it is built, the list keeps its 2-second refresh.
- Answered 2026-11-21 (the user, open question 4, several tabs): "No problem by now because the web socket will fix this soon. Just leave one connection per tab for now."
- Decided 2026-12-17 (the user): moved to the next version, with F45, F53 and F77, planned with the user before any of them is built.
- Decided 2026-12-17 (the user): the server pushes over a WebSocket ("WebSocket"), chosen over a streaming HTTP response, knowing it needs a custom server.
- Decided 2026-12-17 (the user): the socket carries the list and the followed run's progress ("List and progress"), so the run's own HTTP stream goes.
- Decided 2026-12-17 (the user): built first of the three, then F45, then F77.
