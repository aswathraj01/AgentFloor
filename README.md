# AgentFloor

Run a tiny software company from the center of a 3D office. Walk over to a desk, give Cobolt a goal, or open the Game Studio and pitch a new prototype.

![Software Engineering demo](office.png)

## Start in under a minute

With Python 3.10+ and a modern browser, run from this directory

```sh
python3 server.py
```

Open **http://127.0.0.1:8741** in one tab. No packages, keys, accounts or remote calls are required. Stop with Ctrl+C.

- Walk with WASD or click the floor. Approach a desk and choose the nearby inspection prompt or press Enter after walking. Ask the assistant “Who is near me?” to check proximity without changing your selected employee. An ambiguous position prompts you to move closer. Use the department buttons to change rooms.
- In **Demo**, all eight employees progress concurrently while the page is open. Orbit is a fictional example. Code, checks and dialogue are scripted. Switch back from Local to resume the simulation.
- Use **Give Cobolt a goal**, select the department and name your project. Edit the four role briefs, deselect unnecessary ones or change their owners before approval. Cobolt uses fixed rules and has no connection to ChatGPT.
- Each simulated queue has two normal slots and one optional overtime slot. Cancel seeded tasks to make space. Times are shift labels for a rolling queue. A task targets 25 ticks of 1.5 seconds. Pauses or browser throttling can make it late.
- Inspect evidence and accept, reject with a reason to restart the simulation, or cancel. The virtual ledger starts at 100 points per employee and adds 20 for accepted work plus 10 for approved overtime. There is no payout. Review score is accepted decisions divided by all explicit review decisions, with separate local and simulated records. No decisions means unknown. Infrastructure failures, cancelled work, timeouts and nonzero command exits never lower the score automatically.
- **Team** keeps a local audit of simulated hiring, departures and rejections. Retiring or firing cancels the simulation queue and opens that seat for recruitment. Desk templates remain fixed. Local workers have separate identities.
- **Assistant** summarizes the selected desk or a named employee, availability, overdue work and focus items. Send a brief to Cobolt for review. The public fallback needs no private modules.

![Game Studio demo](studio.png)

## Camera and navigation

Drag the scene to orbit or tilt. Use Q/E to rotate, the plus and minus buttons to zoom, and Reset view to recover the room overview. WASD follows the camera. Click the floor to route around workstations or select a monitor, employee or desk label to inspect that seat. The shared security desk sits under the department sign in Demo. Both departments share the same queues, approvals and assistant context across camera changes.

The browser renders perspective geometry with the bundled [Three.js 0.160.0](THREE-LICENSE.txt) distribution. All models and monitor graphics are generated locally by scene.js. There is no runtime CDN. Without WebGL2, the original 2D map automatically provides the same management controls and quadrant navigation. The board remains available when a desk is outside the camera view.

## Optional coding employees · experimental Linux adapter

Default startup never invokes Codex. Choose **one** runner at server startup. The local generator below still works without a model. Coding mode uses [Codex CLI non-interactive JSONL](https://developers.openai.com/codex/noninteractive/) with the [local OSS provider and approval flags](https://developers.openai.com/codex/cli/reference/). Live model compatibility is pending. Offline tests exercise the process boundary, parser and UI with a fake executable.

### Before enabling

1. Use a trusted, single-user Linux machine with merged /usr, /usr/bin/bwrap, user namespaces and nested network/PID sandbox support. Keep secrets out of /usr. Run as an ordinary user.
2. Supply your own trusted standalone native Codex CLI binary. A package manager's JavaScript launcher will not work inside the minimal filesystem. Check its absolute path and version. The startup check runs help and a disposable sandboxed touch probe. An incompatible CLI or blocked namespace stops startup. Keep protections enabled and use demo mode on unsupported hosts.
3. Run your own authorized, **local-only** Ollama service on loopback port 11434 with an already installed tool-capable model. Use the exact local tag from `ollama list`. Disable cloud features and remote forwarding in your service. Only use this on a machine where outbound access is restricted appropriately. AgentFloor checks the exact installed name via `/api/tags` and requires completion and tools via `/api/show` at startup and before each launch. It rejects advertised remote models. Metadata cannot prove local execution or prevent a later provider download. Keep cloud and outbound access disabled. No API keys or ChatGPT sign-in are required by AgentFloor.
4. Choose a fresh scratch directory outside all projects. Replace both example values below. Never point the executable option at an untrusted program.

```sh
python3 readiness.py /absolute/path/to/native/codex YOUR_LOCAL_MODEL_TAG
python3 server.py --codex ../fresh-scratch /absolute/path/to/native/codex YOUR_LOCAL_MODEL_TAG
```

Run the first command separately before starting the server. It requests no inference, uses a temporary sandbox probe and exits nonzero on any blocker. If nested namespaces fail, use a compatible personal Linux host with bubblewrap. Keep isolation enabled. If metadata fails, check the loopback daemon and exact installed tag. Demo and templates need neither service. If a launch fails mid-plan, inspect the board before retrying because earlier desks may already be running.

See the [ARIS Office status contract](COMPANION.md) for trusted local companion setup and privacy limits.

At **http://127.0.0.1:8741** choose Local. Confirm the Codex model label. Assign one desk a brief such as “Implement a Python CSV total calculator and write and run two unit tests.” Alternatively, approve distinct roles in Cobolt's plan. The final confirmation lists every brief before submission. Declining sends none. Each worker gets its role and brief via stdin. Only send information you authorize your local service to process. Project names group results in the UI. Every launch starts empty in a unique folder under the chosen root. No existing source import, shared checkout or automatic merge. The folder ID appears on the desk.

### Reviewing a run

Open Cobolt for a snapshot of outstanding work across departments. Select a row to inspect that desk. Ask the assistant about “failures” or “focus” to see items that need attention. The CLI countdown is a timeout, not a predicted finish time. Local ETA stays unknown during execution. A lost connection leaves the last snapshot visible and disables launches and reviews until reconnected.

Accept or reject a completed local result before replacing it. Rejection records a review without awarding points. **Revise brief** copies the prior task into the form without submitting it. A new launch always requires confirmation and starts in an empty directory. Review history is browser-local. Run state is in memory, so use one tab and finish reviews before restarting the server.

### What the evidence means

The desk, assistant and accepted-work ledger report file counts, total bytes and syntax results without exposing file names or contents. After a clean CLI exit, a separate resource-limited Python process compiles UTF-8 Python source in memory and parses JSON. It never imports or executes generated code. Other formats count as unchecked. The owner must verify behavior and tests before awarding points.

Blank files, hidden entries, node_modules and __pycache__ do not count as deliverables. Symlinks, multiply linked files and special files block acceptance even in ignored directories. Inspection fails closed above 1,024 entries, 12 nested directories, 16 MiB of visible files, 256 KiB per checked file or 2 MiB of combined checked source. Parser errors, timeout or an incomplete check prevent acceptance. Results describe the completed run, not subsequent edits. Run `python3 test_output.py -v` for offline fixture checks.

- The CLI runs with a clean environment, disposable home, fixed argument list, no shell, no inherited provider credentials, ignored user configuration and rules, and ephemeral sessions. Bubblewrap gives it a private PID namespace, read-only system tools and a single writable host task folder. The trusted CLI shares host networking to reach Ollama. Codex applies workspace-write, disabled command networking and web search, and never grants interactive escalations. This does not isolate an untrusted CLI or provide a CPU/disk quota.
- Desks and assistant queries show timestamps, safe event categories, exit codes and reported file-change counts. Commands, paths, model text, reasoning, stderr and raw tool output are never copied to the UI. Briefs and project labels remain visible locally. Do not include secrets.
- **Done** requires a successful process exit, a completed turn without error, at least one nonempty regular deliverable file and no failed output checks. It says nothing about correctness. Inspect scratch files as untrusted code and independently check results before awarding points. A test command exiting successfully is not proof of full coverage.
- Cancel stops the isolated process group. Automatic timeout is five minutes per task. Partial files remain for inspection. Relaunches use a new folder. Closing a tab alone does not cancel work. Stop the server with Ctrl+C.
- Run `python3 test_coding.py -v` with Linux bubblewrap and the browser dependencies described below. These tests use an offline fixture, including two overlapping tasks, rejected consent, timeout, descendant cleanup, failure, event filtering and assistant lookup. No provider connection is needed.

## Optional local generator

On Linux or macOS choose a **new** directory outside the checkout.

```sh
python3 server.py --output ../office-output
```

Select **Local · templates** and confirm a launch. Each desk renders a specific starter file (UI card, store, theme, metrics, design brief, motion, animation or bounds check). Task text becomes an annotation. This is real file generation with fixed recipes, not autonomous AI development. Inspect generated files and perform your own checks before verifying. No provider integration, automatic test execution or paid calls are included.

The Python standard-library server binds IPv4 loopback only. It checks Host, write Origin and a per-process request token. Use only on a trusted single-user machine. Local processes can access it. Never publish, proxy or port-forward it. No workspace import, shell, arbitrary commands or credentials. A fixed isolated-mode Python subprocess receives a JSON string through stdin and emits JSON lines. The parent writes exclusively into a validated project subdirectory without following directory symlinks. Cancel before final commit to prevent creation. This is not an OS sandbox for untrusted programs. Never execute generated code without review.

The server keeps the latest local job per desk in memory. Files survive shutdown. The browser stores simulation, personnel and ledger data in localStorage, including task labels. Avoid confidential inputs. Clear site storage to reset. Multiple tabs are unsupported.

### Local assistant extension

An optional trusted Python file selected at startup via AGENTFLOOR_ASSISTANT can define answer(query, rows, selected) returning plain text. Rows include name, role, status, late and detail. Selected is a zero-based desk index. The module runs with server privileges. No plugin is bundled or fetched.

### Browser checks

In a test environment with port 8741 free

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 test.py
python3 test_scene.py
python3 -m unittest test_output test_lifecycle test_coding test_readiness
```

Set CHROME to an existing Chromium executable if needed. Run `python3 test_scene.py --shots` to refresh the 3D screenshots with WebGL2 enabled. Tests exercise studio dispatch, review, points, staff transitions, storage, assistant handoff and temporary output generation/cancellation.

Next steps include accessible focus preservation during board updates, richer task-specific simulation, automated checks of generated files and additional authorized coding providers. Contributions welcome under [MIT](LICENSE).

### Shared security desk

Vale reports to Cobolt in both demo rooms. Assign a review at the Security desk or redirect a proposal there. Acceptance is blocked until **Remediate & retest** checks an in-memory fixture for a dependency pin, privacy opt-in and a synthetic secret marker. These checks only cover the fixture. No source is scanned. No external plugin is connected.

A future defensive adapter should implement review({approvedProjectId, revision, checks}) returning {tool, revision, findings: [{severity, evidence, remediation, retestStatus}]}. Require explicit workspace and revision approval before each run, restrict evidence to redacted summaries, and fail closed on missing results. This interface is a design contract only.
