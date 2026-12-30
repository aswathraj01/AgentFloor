# AgentFloor

Run a tiny software company from the center of a pixel office. Walk over to a desk, give Cobolt a goal, or open the Game Studio and pitch a new prototype.

![Software Engineering demo](office.png)

## Start in under a minute

With Python 3.10+ and a modern browser, run from this directory

```sh
python3 server.py
```

Open **http://127.0.0.1:8741** in one tab. No packages, keys, accounts or remote calls are required. Stop with Ctrl+C.

- Walk with WASD or click the floor. Press Enter to inspect the closest quadrant, or click a desk. Use the department buttons to change rooms.
- In **Demo**, all eight employees progress concurrently while the page is open. Orbit is a fictional example. Code, checks and dialogue are scripted. Switch back from Local to resume the simulation.
- Use **Give Cobolt a goal**, select the department and name your project. Edit the four role briefs, deselect unnecessary ones or change their owners before approval. Cobolt uses fixed rules and has no connection to ChatGPT.
- Each simulated queue has two normal slots and one optional overtime slot. Cancel seeded tasks to make space. Times are shift labels for a rolling queue. A task targets 25 ticks of 1.5 seconds. Pauses or browser throttling can make it late.
- Inspect evidence and accept, reject with a reason to restart the simulation, or cancel. The virtual ledger starts at 100 points per employee and adds 20 for accepted work plus 10 for approved overtime. There is no payout. Review score measures acceptance rate, not code correctness.
- **Team** keeps a local audit of simulated hiring, departures and rejections. Retiring or firing cancels the simulation queue and opens that seat for recruitment. Desk templates remain fixed. Local workers have separate identities.
- **Assistant** summarizes the selected desk or a named employee, availability, overdue work and focus items. Send a brief to Cobolt for review. The public fallback needs no private modules.

![Game Studio demo](studio.png)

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
```

Set CHROME to an existing Chromium executable if needed. Add --shots to refresh screenshots. Tests exercise studio dispatch, review, points, staff transitions, storage, assistant handoff and temporary output generation/cancellation.

Next steps include collision-aware walking, accessible focus preservation during board updates, richer task-specific simulation, automated checks of generated files and a separately authorized AI provider adapter. Contributions welcome under [MIT](LICENSE).

### Shared security desk

Vale reports to Cobolt in both demo rooms. Assign a review at the Security desk or redirect a proposal there. Acceptance is blocked until **Remediate & retest** checks an in-memory fixture for a dependency pin, privacy opt-in and a synthetic secret marker. These checks only cover the fixture. No source is scanned. No external plugin is connected.

A future defensive adapter should implement review({approvedProjectId, revision, checks}) returning {tool, revision, findings: [{severity, evidence, remediation, retestStatus}]}. Require explicit workspace and revision approval before each run, restrict evidence to redacted summaries, and fail closed on missing results. This interface is a design contract only.
