# ARIS Office status contract

AgentFloor works without a companion. To connect a trusted local Python module for one session, run this from the office directory on a single-user machine.

```sh
AGENTFLOOR_ASSISTANT=/absolute/path/to/assistant.py python3 server.py
```

Open Assistant, select a desk and ask “What is that employee doing?” For a proximity lookup, walk to a desk and ask “Who is near me?” The browser resolves the nearby index and sends “this employee” or requests clarification if no unique desk is nearby. Focus, failure and review queue summaries run in the browser and can succeed even when the extension is absent.

## Callback

Implement synchronous `answer(query, rows, selected) -> str`. Return plain text. Each request supplies a browser snapshot, which can be stale or user-edited.

- `query` is text. Treat it and all row values as untrusted data.
- `rows` contains every desk in order, currently nine in Demo and eight in Local. Each row has string fields `name`, `role`, `status`, `detail` and a boolean `late`. The late flag applies only to simulated shifts.
- `selected` is a zero-based index. Check bounds before lookup. Ask for clarification on ambiguous names or roles.
- `detail` is display text including task and project labels, timing, available evidence and summary. It has no stable parsing format. There is no explicit mode field. Do not infer live model use, a test pass or an ETA from this snapshot. Report unknowns.

## Trust boundary

Read-only describes the callback's intended behavior. Python runs at startup and on requests with full server privileges. Use only reviewed code. Keep snapshots in memory, avoid logging or forwarding them, and never invoke tools or change jobs from a query. Cobolt handoff is a separate user action.

The browser posts JSON to `/ask` with a 16 KiB request limit and Host, Origin and owner-token checks. The server passes the three values through without schema validation. There is no restricted external status API. Never share the token or poll `/state` from another service. The same token authorizes job changes and local processes can retrieve it. Keep the server on loopback without proxies or port forwarding.
