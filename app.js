const $ = (id) => document.getElementById(id);
const names = ["Mia", "Kai", "Sol", "Remy", "Ivy", "Dex", "Luna", "Juno"];
const roles = [
  "Frontend",
  "Backend",
  "Design",
  "Analytics",
  "Producer / design",
  "Gameplay",
  "Art / animation",
  "QA / playtest",
];
const files = [
  "card.js",
  "store.py",
  "theme.css",
  "metrics.py",
  "brief.md",
  "motion.js",
  "sprite.css",
  "playtest.py",
];
const colors = ["#9edfff", "#70ebbb", "#ff93af", "#d7adff"];
const samples = [
  "Render search results",
  "Index records",
  "Tune palette",
  "Measure retention",
  "Plan tutorial",
  "Adjust jump",
  "Animate pickup",
  "Test bounds",
];
const snippets = [
  "return items.map(card)",
  "return index(rows)",
  "--accent: #79efca",
  "mean(session_times)",
  "Goal: reach the beacon",
  "y += speed * dt",
  "animation: hop .6s",
  "assert x < width",
];
const habits = [
  "Visual thinker · I sketch layouts first",
  "Methodical · I trace every record",
  "Curious · I compare palettes",
  "Skeptical · I check totals twice",
  "Decisive · I trim scope early",
  "Experimental · I tune one jump at a time",
  "Playful · I block out keyframes",
  "Persistent · I try edge cases first",
];
names.push("Vale");
roles.push("Senior Cybersecurity Lead");
files.push("review.fixture");
samples.push("Check dependency pins and privacy defaults");
snippets.push("fixture.telemetry = false");
habits.push(
  "Reports to Cobolt · I require retests. Secure coding, privacy, dependency and secret hygiene.",
);
const points = (e) => 20 + (e.ot ? 10 : 0);
const time = () => new Date().toLocaleTimeString();
const make = (project, task) => ({
  project,
  task,
  id: crypto.randomUUID(),
  status: "Queued",
  events: [],
  step: 0,
});
const seed = () =>
  names.map((_, i) => [
    make(i >= 4 ? "Orbit sample" : i % 2 ? "Beacon" : "Atlas", samples[i]),
    {
      ...make(i >= 4 ? "Orbit sample" : "Atlas", "Review " + files[i]),
      due: "17:00",
    },
  ]);
let state = JSON.parse(localStorage.floor1 || "null") || {
  queues: seed(),
  ledger: [],
};
let room = 0,
  slot = 0,
  x = 50,
  y = 62,
  local = false,
  api = {},
  pending = false;
const defaults = names.map((name, i) => ({
  name,
  role: roles[i],
  habit: habits[i],
  key: i,
}));
state.team ??= structuredClone(defaults);
state.audit ??= [];
state.declined ??= [];
state.team[8] ??= structuredClone(defaults[8]);
state.queues[8] ??= seed()[8];
function roster() {
  (local ? defaults : state.team).forEach((a, i) => {
    names[i] = a.name;
    roles[i] = a.role;
    habits[i] = a.habit;
  });
}
function audit(action, detail) {
  state.audit.unshift({
    key: state.team[slot].key,
    name: names[slot],
    action,
    detail,
    at: new Date().toLocaleString(),
  });
  save();
}
function summary(i = slot) {
  const key = local ? i : state.team[i].key;
  const accepted = state.ledger.filter(
    (e) => e.local === local && e.key === key,
  );
  const rejected = local ? state.declined.filter(e => e.slot === i).length : state.audit.filter(
    (e) => e.key === key && e.action === "Rejected" && !local,
  ).length;
  const count = accepted.length + rejected;
  return (
    accepted.length +
    " accepted · " +
    (rejected + " rejected") +
    " · Review score " +
    (count
      ? Math.round((100 * accepted.length) / count) + "%"
      : "unknown") +
    " · " +
    (100 + accepted.reduce((v, e) => v + points(e), 0)) +
    " pts"
  );
}
roster();
function declined(j) {
  return local && state.declined.some(e => e.id === j.id);
}
function phase(j) {
  if (local && api.disconnected) return "Connection lost";
  if (!j) return local && !api.enabled ? "Offline" : "Idle";
  if (paid(j)) return "Accepted";
  if (declined(j)) return "Rejected";
  return j.phase || (j.status === "Done" ? "Awaiting review" : j.status);
}
function diagnostics(j) {
  if (!j.coding) return "";
  const remaining = j.deadline && j.status === "Running" &&
    j.phase !== "Checking output" && !api.disconnected
    ? " · CLI timeout in " + Math.max(0, Math.ceil((j.deadline-Date.now())/1000)) + "s" : "";
  return phase(j) + remaining + "\n" + (j.commands ?? 0) +
    " commands · " + (j.nonzeroExits ?? 0) + " nonzero exits" +
    (j.failure ? "\n" + j.failure : "");
}
function timing(j) {
  if(local && api.disconnected) return "Last known state only · reconnecting";
  const estimate = j.end || j.status === "Done" ? "finished" :
    local ? "unknown" : j.status === "Paused" ? "paused" :
    j.status === "Queued" ? "pending" : Math.ceil((25-j.step)*1.5)+"s estimated";

  return (
    "Started " +
    (j.started ? new Date(j.started).toLocaleTimeString() : "—") +
    " · " +
    (j.started
      ? Math.floor(((j.end || Date.now()) - j.started) / 1000) + "s elapsed"
      : "pending") +
    " · ETA " +
    estimate +
    " · Last " +
    (local
      ? j.events.at(-1)?.at || "—"
      : j.events[0]?.message.slice(0, 11) || "—")
  );
}
const save = () => (localStorage.floor1 = JSON.stringify(state));
const current = (i) => (local ? api.jobs?.[i] : state.queues[i][0]);
function add(parent, tag, label, click) {
  const node = document.createElement(tag);
  node.textContent = label;
  if (click) node.onclick = click;
  $(parent).append(node);
  return node;
}
function event(j, message) {
  j.events.unshift({ message: time() + "  " + message });
  j.events.length = Math.min(10, j.events.length);
}
function tick() {
  if (local) return;
  state.queues.forEach(([j], i) => {
    if (!j || !["Queued", "Running"].includes(j.status)) return;
    j.status = "Running";
    j.started ??= Date.now();
    j.step++;
    if (j.step === 2) event(j, habits[i]);
    if (j.step % 5 === 1)
      event(
        j,
        ["Opened ", "Editing ", "Previewed ", "Saved ", "Checking "][
          Math.floor(j.step / 5)
        ] + files[i],
      );
    if (j.step === 25) {
      j.end = Date.now();
      j.status = "Done";
      event(j, "Synthetic checks passed");
    }
  });
  save();
  draw();
}
function walk(a, b) {
  x = Math.min(96, Math.max(4, a));
  y = Math.max(27, Math.min(98, b));
  $("ceo").style.left = x + "%";
  $("ceo").style.top = y + "%";
}
function select(i, move = true) {
  if (window.office3D) window.office3D.visit(i, move);
  if (i !== 8) room = i >> 2;
  slot = i;
  if (move && !window.office3D) walk(i % 2 ? 53 : 47, i % 4 < 2 ? 47 : 85);
  $("project").value = current(i)?.project || "";
  $("floor").classList.toggle("arcade", !!room);
  $("eng").classList.toggle("active", !room);
  $("game").classList.toggle("active", !!room);
  $("sign").textContent = room ? "✦ GAME STUDIO ✦" : "▤ ENGINEERING";
  $("profile").replaceChildren();
  add("profile", "small", "DESK 0" + (i + 1) + "　/　" + roles[i]);
  add("profile", "h1", names[i]);
  add(
    "profile",
    "small",
    habits[i] + " · 100 pts base" + (local ? "" : " · 09–17 simulated"),
  );
  $("desks").replaceChildren();
  for (let k = 0; k < 4; k++) {
    let n = room * 4 + k,
      d = add("desks", "button", "", () => select(n));
    d.className = "desk" + (n === i ? " active" : "");
    d.style.cssText =
      "left:" +
      (k % 2 ? 61 : 8) +
      "%;top:" +
      (k < 2 ? 24 : 61) +
      "%;--shirt:" +
      colors[k] +
      ";--hair:" +
      ["#533652", "#242441", "#a74f43", "#48388a"][k];
    d.innerHTML = "<b></b><em></em><span></span>";
    d.title = roles[n];
  }
  draw();
}
function outputEvidence(job) {
  const result = job.inspection;
  if (!result) {
    return job.status === "Running"
      ? "Output check pending"
      : "No completed output check";
  }
  const checked = result.python + result.json;
  return [
    result.files + " nonempty file(s) · " + result.bytes + " bytes",
    "Syntax passed · Python " + result.python + " · JSON " + result.json,
    "Unsafe entries " + (result.unsafe ?? 0) + " · Blank " + (result.blank ?? 0),
    "Invalid " + result.invalid + " · Other formats unchecked " +
      (result.files - checked - result.invalid),
  ].join("\n");
}

function draw() {
  $("specialist").hidden = local;
  $("specialist").textContent =
    "◇ " + names[8] + " · Security · " + (current(8)?.status || "Idle");
  const j = current(slot),
    q = state.queues[slot];
  $("mode").options[1].textContent = api.model
    ? "Local · Codex"
    : "Local · templates";
  $("notice").textContent =
    local && api.model
      ? "Codex / Ollama · " + api.model + " · isolated scratch · 5 min limit"
      : local
        ? api.enabled
          ? "Real file · fixed " + files[slot] + " recipe. Brief added as text."
          : "Runner offline. Start with --output NEW_DIRECTORY."
        : "Simulation only · synthetic events and checks";
  if(local && api.disconnected) $("notice").textContent="Connection lost · showing last known records. Confirm status before retrying.";
  $("assign").querySelector("button").disabled=local && (!api.enabled || !!api.disconnected);
  $("board").replaceChildren();
  $("projects").replaceChildren();
  const projects = new Set();
  names.forEach((name, i) => {
    const a = current(i);
    if (a) projects.add(a.project);
    if (i >> 2 !== room) return;
    const desk = $("desks").children[i % 4];
    desk.classList.toggle("busy", a?.status === "Running" && !(local && api.disconnected));
    desk.lastChild.textContent = name + " · " + (local ? phase(a) : a?.status || "Idle");
    let card = add("board", "button", name + "　/　" + roles[i], () =>
      select(i),
    );
    card.append(
      document.createElement("br"),
      a ? a.project + " · " + a.task : phase(a),
    );
    if (!local && state.queues[i].length > 1)
      card.append(
        document.createElement("br"),
        "Next · " +
          state.queues[i]
            .slice(1)
            .map((t) => t.project + " · " + t.task)
            .join(" → "),
      );
  });
  projects.forEach((p) => add("projects", "option", p));
  // Keep the cancel target stable across event polls, even on slow GPUs.
  const cancelId = local && !api.disconnected && j?.status === "Running" ? j.id : "";
  const retainCancel = cancelId && $("actions").dataset.cancel === cancelId;
  if (!retainCancel) $("actions").replaceChildren();
  $("actions").dataset.cancel = cancelId;
  for (const key of ["work", "events", "code"]) $(key).replaceChildren();
  add("work", "p", summary());
  if (!j) {
    $("code").textContent = "Waiting for a brief";
    return;
  }
  add("work", "small", j.project + " / " + j.status);
  add("work", "h3", j.task);
  if (j.coding)
    add(
      "work",
      "small",
      "Scratch folder · " + j.id + " · review files locally",
    );

  if (j.coding) add("work","div",diagnostics(j)).className="diagnostics";
  add("work", "p", timing(j));
  if (!local)
    add(
      "work",
      "small",
      "Cobolt · Due " +
        (j.due || "13:00") +
        (j.ot ? " · Overtime approved" : "") +
        (j.rework ? " · Revision " + j.rework : ""),
    );
  if (paid(j)) add("work", "p", "Cobolt · Verified. Good work!");

  if (!local) {
    const bar = add("work", "progress", "");
    bar.max = 25;
    bar.value = j.step;
    if (["Running", "Paused"].includes(j.status))
      add(
        "actions",
        "button",
        j.status === "Paused" ? "Resume" : "Pause",
        () => {
          j.status = j.status === "Paused" ? "Running" : "Paused";
          event(j, j.status);
          save();
          draw();
        },
      );
  }
  if (!local && slot === 8) {
    const report = fixtureReview(!!j.fixed);
    add("work", "p", "Fixture only · " + report.join(" · "));
    if (report.length > 1 && j.status === "Done") {
      add("actions", "button", "Remediate & retest", () => {
        j.fixed = true;
        event(j, fixtureReview(true).join(" · "));
        save();
        draw();
      });
    }
  }
  const reviewable = j.status === "Done" && !paid(j) && !declined(j) &&
    (!local || !api.disconnected) && (slot !== 8 || j.fixed);
  if (reviewable)
    add(
      "actions",
      "button",
      local ? "Verify & accept" : j.ot ? "Accept +30" : "Accept +20",
      () => {
        if (
          local &&
          !confirm(
            j.coding
              ? outputEvidence(j) +
                "\nSyntax checks cannot verify behavior. Have you inspected the files and independently verified the requested behavior and tests? Award 20 virtual points?"
              : "Have you reviewed the generated file and verified its outcome and tests? Award 20 virtual points?",
          )
        )
          return;
        if (!paid(j)) {
          state.ledger.unshift({
            key: local ? slot : state.team[slot].key,
            name: names[slot],
            ot: !!j.ot,
            id: j.id,
            slot,
            inspection: j.coding ? j.inspection : undefined,
            task: j.coding ? "Codex " + j.id : j.task,
            project: j.project,
            at: new Date().toLocaleString(),
            local,
          });
          if (!local) {
            q.shift();
            if (q.length)
              event(q[0], "Cobolt · Good work on the last delivery!");
          }
          save();
          draw();
        }
      },
    );
  if (local && reviewable) add("actions","button","Reject output",()=>{
    if(!confirm("Record one rejected review? No points will be paid and no new run will start."))return;
    state.declined.unshift({slot,id:j.id,at:new Date().toLocaleString(),project:j.project});
    save();draw();
  });
  if (local && !api.disconnected && (declined(j) || ["Timed out","Failed","Cancelled"].includes(j.status)))
    add("actions","button","Revise brief",()=>{
      $("project").value=j.project;
      $("task").value=j.task;
      $("task").focus();
    });
  if (!local && j.status === "Done")
    add("actions", "button", "Reject & rework", () => {
      const reason = prompt(
        "What needs correction?",
        "Check edge cases and rerun tests.",
      );
      if (!reason?.trim()) return;
      audit("Rejected", j.task + " " + reason);
      delete j.end;
      delete j.started;
      j.rework = (j.rework || 0) + 1;
      j.status = "Queued";
      j.step = 0;
      event(j, "Cobolt · Rejected: " + reason.slice(0, 160));
      save();
      draw();
    });
  if (!local)
    add("actions", "button", "Cancel", () => {
      q.shift();
      save();
      draw();
    });
  else if (j.status === "Running" && !retainCancel && !api.disconnected)
    add("actions", "button", "Cancel", () =>
      post({ slot, action: "cancel", id: j.id }).catch(()=>alert("Cancellation unconfirmed. Refresh the desk before retrying.")),
    );
  const log = local ? [...j.events].reverse() : j.events;
  $("code").textContent = local
    ? j.coding
      ? outputEvidence(j) +
        (paid(j) ? "\nOwner verified · no automated test verdict" : "\nBehavioral tests unverified")
      : log.find((e) => e.code)?.code || "—"
    : files[slot] + "\n\n" + snippets[slot].slice(0, j.step * 2);
  log.forEach((e) =>
    add("events", "div", (e.at ? e.at + " · " : "") + e.message),
  );
}
function paid(j) {
  return state.ledger.some((e) => e.id === j.id);
}
let refreshIndex = 0, lastApplied = 0;
async function refresh() {
  const ticket=++refreshIndex;
  try {
    const res = await fetch("/state", {signal: AbortSignal.timeout(6000)});
    if(!res.ok) throw Error();
    const next=await res.json();
    if (ticket <= lastApplied) return;
    lastApplied = ticket;
    api=next;
  } catch {
    if (ticket <= lastApplied) return;
    lastApplied = ticket;
    api = {...api,disconnected:true};
  }
  if (local) draw();
}
async function post(data) {
  const res = await fetch("/job", {
    method: "POST",
    headers: { "X-Owner": api.token },
    body: JSON.stringify(data),
  });
  if (res.status === 503)
    throw Error("Launch blocked. " + (await res.json()).reason);
  if (!res.ok)
    throw Error("Runner rejected this request. Check the desk and project.");
  await refresh();
}
async function dispatch(project, list) {
  if (local && list.some((a) => a.i === 8)) {
    alert("Security is fixture-only");
    return false;
  }
  if (
    pending ||
    !project.trim() ||
    list.some((a) => !a.task.trim()) ||
    !list.length
  )
    return false;
  const requestedLocal = local;
  let approveModel;
  if (local) {
    await refresh();
    if (!local) return false;
    approveModel = api.model;
    for (const entry of list) {
      const prior = current(entry.i);
      if (prior?.status === "Done" && !paid(prior) && !declined(prior)) {
        alert("Review " + names[entry.i] + "’s last result before assigning new work.");
        return false;
      }
      entry.previousJob = prior?.id ?? null;
    }
    if (
      api.disconnected || !api.enabled ||
      list.some(({ i }) => current(i)?.status === "Running")
    ) {
      alert("Enable the runner and choose available desks.");
      return false;
    }
    if (
      !confirm(
        approveModel
          ? "Launch Codex via your authorized local Ollama model " +
              approveModel +
              "? Each brief goes to a new empty sandbox for up to five minutes. Never include secrets.\n" +
              list.map((a) => names[a.i] + " · " + a.task).join("\n")
          : "Create " +
              list.length +
              " starter file(s) in " +
              project +
              "? This replaces the selected desks’ previous previews.",
      )
    )
      return false;
  }
  if (!local) {
    if (list.some((a) => state.team[a.i].vacant)) {
      alert("Recruit first");
      return false;
    }
    const counts = state.queues.map((q) => q.length);
    for (const a of list) {
      const count = ++counts[a.i];
      if (count > 3) {
        alert(names[a.i] + " needs rest. Finish work or reassign.");
        return false;
      }
      a.ot = count === 3;
      a.due = ["13:00", "17:00", "19:00"][count - 1];
    }
    const extra = list.filter((a) => a.ot);
    if (
      extra.length &&
      !confirm(
        "Cobolt · Approve 2h simulated overtime until 19:00 for " +
          extra.map((a) => names[a.i]).join(", ") +
          "? +10 pts on acceptance.",
      )
    )
      return false;
  }
  pending = true;
  try {
    for (const { i, task, ot, due, previousJob } of list) {
      if (requestedLocal)
        await post({ slot: i, project, task, action: "start", approveModel, previousJob });
      else state.queues[i].push({ ...make(project, task), ot, due });
    }
    save();
    select(list[0].i, false);
    return true;
  } catch (e) {
    alert(e.message + " Check the board before retrying.");
    return false;
  } finally {
    pending = false;
  }
}
$("assign").onsubmit = async (e) => {
  e.preventDefault();
  if (await dispatch($("project").value, [{ i: slot, task: $("task").value }]))
    $("task").value = "";
};
$("manage").onclick = () => {
  $("content").innerHTML =
    '<h1>Cobolt</h1><p>Department head · local rules, no ChatGPT connection</p><form id="plan"><select id="dept"><option>Software Engineering</option><option>Game Studio</option></select><input required id="title" placeholder="New or existing project" maxlength="32"><input required id="goal" placeholder="Your goal" maxlength="100"><button>Plan work</button></form><div id="proposal"></div>';
  if (!local)
    add(
      "content",
      "p",
      "Security desk · " +
        names[8] +
        " · " +
        (current(8)?.events[0]?.message || "No evidence yet"),
    );
  const briefing=add("content","div","");
  briefing.id="briefing";
  add("briefing","h2",local ? "Local desk report" : "Simulation · desk report");
  const attention=names.flatMap((name,i)=>{
    const job=current(i);
    if(!job || paid(job) || declined(job))return [];
    const priority=["Failed","Timed out","Paused"].includes(job.status) ? 0 :
      job.status==="Done"?1:2;
    return [{i,job,name,priority}];
  }).sort((a,b)=>a.priority-b.priority);
  if(local && (!api.enabled || api.disconnected))add("briefing","p","Runner unavailable.");
  else if(!attention.length)add("briefing","p","No open work.");
  else for(const {name,i,job} of attention){
    const item=add("briefing","button",name+" · "+phase(job)+" · "+job.project,()=>{
      $("modal").close();select(i);
    });
    if(job.failure)item.append(document.createElement("br"),job.failure);
    else if(!local)item.append(" · due "+(job.due||"13:00"));
    else if(job.inspection)item.append(" · "+job.inspection.files+" file(s)");
  }
  $("dept").selectedIndex = room;
  $("title").pattern = $("project").pattern;
  $("plan").oninput = () => $("proposal").replaceChildren();
  $("plan").onsubmit = (e) => {
    e.preventDefault();
    $("proposal").replaceChildren();
    const start = $("dept").selectedIndex * 4,
      rows = [];
    add(
      "proposal",
      "p",
      local
        ? api.model
          ? "Codex · independent scratch directories. Review each brief."
          : "Real starter recipes only. Review before launching."
        : "Select and edit simulated assignments.",
    );
    for (let k = start; k < start + 4; k++) {
      const check = add("proposal", "input", "");
      check.type = "checkbox";
      check.checked = true;
      add(
        "proposal",
        "label",
        roles[k] +
          (local ? "" : " · " + state.queues[k].length + "/3 slots used"),
      );
      const who = add("proposal", "select", "");
      names
        .slice(0, local ? 8 : 9)
        .forEach((n, i) =>
          who.add(
            new Option(
              n +
                " · " +
                roles[i] +
                (local && !api.model ? " / " + files[i] : ""),
              i,
            ),
          ),
        );
      who.selectedIndex = k;
      const brief = add("proposal", "input", "");
      brief.maxLength = 160;
      brief.value =
        [
          "Build UI",
          "Implement storage",
          "Design theme",
          "Define metrics",
          "Scope core loop",
          "Implement movement",
          "Animate sprites",
          "Verify boundaries",
        ][k] +
        " — " +
        $("goal").value;
      rows.push({ check, who, brief });
    }
    add("proposal", "button", "Approve & dispatch", async () => {
      const list = rows
        .filter((r) => r.check.checked)
        .map((r) => ({ i: +r.who.value, task: r.brief.value }));
      if (
        !list.length ||
        list.some((a) => !a.task.trim()) ||
        (local && new Set(list.map((a) => a.i)).size !== list.length)
      )
        return alert("Check briefs and use distinct local desks.");
      if (await dispatch($("title").value, list)) $("modal").close();
    }).className = "primary";
  };
  $("modal").showModal();
};
$("pay").onclick = () => {
  $("content").innerHTML =
    "<h1>Virtual ledger</h1><p>100 base points each · +20 per accepted task. No cash value.</p>";
  const entries = state.ledger.filter((e) => e.local === local);
  names.forEach((n, i) =>
    add(
      "content",
      "p",
      n +
        "　" +
        (100 +
          entries
            .filter((e) => e.key === (local ? i : state.team[i].key))
            .reduce((v, e) => v + points(e), 0)) +
        " pts · " +
        entries.filter((e) => e.key === (local ? i : state.team[i].key))
          .length +
        " accepted",
    ),
  );
  if(local && state.declined.length){
    add("content","h2","Rejected · no points");
    state.declined.forEach(e=>add("content","p",e.at+" · "+names[e.slot]+" · "+e.project));
  }
  add("content", "h2", local ? "Owner verified" : "Synthetic checks");
  entries.forEach((e) =>
    add(
      "content",
      "p",
      e.at +
        " · " +
        e.name +
        (e.ot ? " +20 +10 OT (2h) · " : " +20 · ") +
        e.project +
        " / " +
        e.task +
        (e.inspection ? " · " + outputEvidence(e) : ""),
    ),
  );
  $("modal").showModal();
};
$("close").onclick = () => $("modal").close();
$("mode").onchange = async () => {
  if (slot === 8) slot = room * 4;
  local = !!$("mode").selectedIndex;
  roster();
  await refresh();
  select(slot, false);
};
$("game").onclick = () => select(4);
$("eng").onclick = () => select(0);
$("floor").onclick = (e) => {
  if (window.office3D) return;
  if (e.target.closest("button")) return;
  const r = $("floor").getBoundingClientRect();
  walk(
    ((e.clientX - r.left) * 100) / r.width,
    ((e.clientY - r.top) * 100) / r.height,
  );
  document.activeElement.blur();
};
document.onkeydown = (e) => {
  if ($("modal").open || e.target.matches("input,select")) return;
  if (window.office3D) return;
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d"].includes(k)) {
    document.activeElement.blur();
    walk(
      x + 5 * ((k === "d") - (k === "a")),
      y + 7 * ((k === "s") - (k === "w")),
    );
  }
  if (k === "enter" && !e.target.matches("button"))
    select(room * 4 + (x > 50 ? 1 : 0) + (y > 58 ? 2 : 0), false);
};
const specialist = add("desks", "button", "Security", () => select(8));
specialist.id = "specialist";
$("game").after(specialist);
function fixtureReview(fixed) {
  const fixture = {
    pin: fixed ? "1.0.0" : "*",
    telemetry: !fixed,
    secretPlaceholder: !fixed,
  };
  const report = [];
  if (fixture.pin === "*") report.push("Medium · unpinned dependency");
  if (fixture.telemetry) report.push("Medium · telemetry enabled");
  if (fixture.secretPlaceholder) report.push("High · synthetic secret marker");
  return report.length
    ? report
    : ["Retested · fixture pinned, telemetry off, marker removed"];
}
walk(x, y);
select(0, false);
setInterval(() => (local ? refresh() : tick()), 1500);
$("hr").onclick = () => {
  const a = state.team[slot],
    q = state.queues[slot];
  $("content").innerHTML = "<h1>Team desk</h1>";
  add("content", "p", names[slot] + " / " + summary());
  add(
    "content",
    "p",
    local
      ? "Local workers · no HR actions or automatic quality assessment."
      : "Simulation · review score = accepted ÷ all review decisions. Cobolt recommends " +
          (a.vacant
            ? "recruiting a replacement."
            : q.length >= 2
              ? "redistributing work."
              : "checking the work stream before acceptance."),
  );
  if (!local) {
    if (a.vacant) {
      const f = add("content", "form", "");
      for (const label of ["Name", "Role", "Personality & strengths"]) {
        const input = document.createElement("input");
        input.placeholder = label;
        input.required = true;
        input.maxLength = label === "Name" ? 10 : 45;
        f.append(input);
      }
      const hire = document.createElement("button");
      hire.textContent = "Recruit";
      f.append(hire);
      f.onsubmit = (e) => {
        e.preventDefault();
        const [name, role, habit] = Array.from(
          f.querySelectorAll("input"),
          (i) => i.value.trim(),
        );
        if (!name || !role || !habit) return;
        state.team[slot] = { name, role, habit, key: crypto.randomUUID() };
        roster();
        audit("Hired", role + " · " + habit);
        select(slot, false);
        $("modal").close();
      };
    } else {
      for (const action of ["Retire", "Fire"])
        add("content", "button", action, () => {
          if (
            !confirm(
              action +
                " virtual employee " +
                a.name +
                " and cancel all simulated tasks?",
            )
          )
            return;
          const cancelled = q.splice(0).map((j) => j.task);
          audit(action, summary() + " · Cancelled: " + cancelled.join(", "));
          state.team[slot] = {
            vacant: true,
            key: crypto.randomUUID(),
            name: "Vacant",
            role: defaults[slot].role,
            habit: "Recruit via Team",
          };
          save();
          roster();
          select(slot, false);
          $("modal").close();
        });
    }
    add("content", "h2", "Staff history");
    state.audit.forEach((e) =>
      add("content", "p", [e.at, e.name, e.action, e.detail].join(" · ")),
    );
  }
  $("modal").showModal();
};
$("aris").onclick = async () => {
  await refresh();
  $("content").innerHTML =
    '<h1></h1><p></p><form id="ask"><input required maxlength="100" placeholder="What is that employee doing?"><button>Ask</button></form><pre id="answer"></pre><button id="route">Send brief to Cobolt for planning</button>';
  $("content").querySelector("h1").textContent = api.assistant
    ? "✧ ARIS · Chief of staff"
    : "✧ Office assistant";
  $("content").querySelector("p").textContent =
    (local ? "Local records" : "Simulated records") +
    " only · Try a name, “near me”, “focus” or “failed”.";
  const field = $("ask").firstChild;
  $("route").onclick = () => {
    const brief = field.value;
    $("modal").close();
    $("manage").click();
    $("goal").value = brief;
  };
  $("ask").onsubmit = async (e) => {
    e.preventDefault();
    const query = field.value,
      q = query.toLowerCase();
    const nearby=/\b(near me|nearby|beside me|next to me)\b/.test(q);
    const target=nearby ? window.office3D?.nearby : slot;
    if(nearby && target==null){
      $("answer").textContent="Walk closer to a desk or select an employee by name.";
      return;
    }
    if(local&&api.disconnected){$("answer").textContent="Connection lost. Live status unavailable.";return}
    const rows = names.slice(0,local?8:9).map((name, i) => {
      const j = current(i);
      const status =
        (j && (paid(j) || declined(j)) ? phase(j) : j?.status) ||
        (!local && state.team[i].vacant
          ? "Vacant"
          : local && !api.enabled
            ? "Offline"
            : "Idle");
      const detail =
        (j
          ? [
              j.project,
              j.coding
                ? diagnostics(j) + "\nCodex scratch " +
                  j.id +
                  " · " +
                  j.events
                    .slice(-3)
                    .map((e) => e.message)
                    .join(", ")
                : "",
              j.task,
              timing(j),
              local
                ? j.coding
                  ? outputEvidence(j) + (paid(j) ? " · owner verified" : " · behavioral tests unverified")
                  : "Tests unknown"
                : "Due " +
                  (j.due || "13:00") +
                  " · revisions " +
                  (j.rework || 0),
              (local ? j.events.at(-1) : j.events[0])?.message || "No events",
            ].join("\n")
          : "No current task") +
        "\n" +
        summary(i) +
        (j?.failure ? "\nBlocker · "+j.failure : "\nNo additional blockers recorded");
      return {
        name,
        role: roles[i],
        status,
        detail,
        late: !!(
          !local &&
          j?.started &&
          !j.end &&
          Date.now() - j.started > 37500
        ),
      };
    });
    let answer;
    if (/\b(failed|failures|errors|focus|priorities|review queue)\b/.test(q)) {
      const filter=/failed|failures|errors/.test(q)?["Failed","Timed out"]:["Failed","Timed out","Paused","Done"];
      answer=rows.flatMap((r,i)=>filter.includes(r.status)||r.late ?
        [r.name+" · "+phase(current(i))+" · "+current(i).project+
          (current(i).failure?" · "+current(i).failure:"")]:[]).join("\n")||"No matching open items.";
    } else if (api.assistant) {
      const r = await fetch("/ask", {
        method: "POST",
        headers: { "X-Owner": api.token },
        body: JSON.stringify({ query:nearby?"this employee":query, rows, selected: target }),
      });
      answer = r.ok ? await r.json() : "Assistant unavailable";
    } else {
      const matches = rows.filter((r) => q.includes(r.name.toLowerCase()));
      const row = !nearby && matches.length === 1 ? matches[0] : rows[target];
      answer = /available|availability|focus|overdue/.test(q)
        ? rows
            .filter((r) =>
              q.includes("overdue")
                ? r.late
                : q.includes("focus")
                  ? ["Done", "Paused", "Failed"].includes(r.status)
                  : r.status === "Idle",
            )
            .map((r) => r.name + " · " + r.status)
            .join("\n") || "None recorded"
        : row.name + " · " + row.status + "\n" + row.detail;
    }
    $("answer").textContent = answer;
  };
  $("modal").showModal();
};
