import { useCallback, useEffect, useRef, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const stages = ["Planning", "Designing", "Building", "Review"];

const initialState = {
  title: "My dashboard",
  notes: "I was working on a dashboard. Continue from where I left off...",
  stage: "Designing",
  activeTab: "Editor",
  selectedComponents: ["Chart", "Text"],
  scrollPosition: 0,
  permissions: "Anyone with workspace ID",
  calculations: { total: 0, formula: "Visitors × Conversion rate" },
  completedActions: ["Created workspace"],
  updatedBy: "This device"
};

export default function App() {
  const [workspaceId, setWorkspaceId] = useState("team-demo");
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState(initialState);
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState("Connecting...");
  const [lastSaved, setLastSaved] = useState("");
  const [dirty, setDirty] = useState(false);
  const [deviceName, setDeviceName] = useState("Device A");
  const [remoteNotice, setRemoteNotice] = useState("");
  const saveTimer = useRef(null);
  const versionRef = useRef(0);
  const dirtyRef = useRef(false);
  const stateRef = useRef(state);

  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { versionRef.current = version; }, [version]);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);

  const localKey = `statesync:${workspaceId}`;

  const fetchWorkspace = useCallback(async (quiet = false) => {
    if (!navigator.onLine) {
      setConnected(false);
      if (!quiet) setStatus("Offline — using local recovery");
      return;
    }
    try {
      const response = await fetch(`${API}/api/workspaces/${encodeURIComponent(workspaceId)}`);
      if (!response.ok) throw new Error("Could not load workspace");
      const data = await response.json();
      setConnected(true);
      setVersion(data.version);
      versionRef.current = data.version;

      const localDraft = localStorage.getItem(localKey);
      if (localDraft && !dirtyRef.current) {
        const draft = JSON.parse(localDraft);
        if (draft.savedAt && new Date(draft.savedAt) > new Date(data.updatedAt)) {
          setState(draft.state);
          setDirty(true);
          setStatus("Offline draft found — syncing...");
          return;
        }
      }

      if (!dirtyRef.current) {
        setState(data.state);
        stateRef.current = data.state;
        setStatus("Workspace restored");
        setLastSaved(data.updatedAt);
        setRemoteNotice("Latest saved state loaded from shared database.");
      }
    } catch {
      setConnected(false);
      if (!quiet) setStatus("Server unavailable — local mode");
      const draft = localStorage.getItem(localKey);
      if (draft) {
        try { setState(JSON.parse(draft).state); } catch {}
      }
    }
  }, [workspaceId, localKey]);

  useEffect(() => {
    fetchWorkspace();
    const poll = setInterval(() => fetchWorkspace(true), 3000);
    const online = () => { setStatus("Back online — syncing..."); fetchWorkspace(); };
    const offline = () => { setConnected(false); setStatus("Offline — changes saved on this device"); };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      clearInterval(poll);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [fetchWorkspace]);

  const saveNow = useCallback(async (nextState) => {
    const savedAt = new Date().toISOString();
    localStorage.setItem(localKey, JSON.stringify({ state: nextState, savedAt }));
    if (!navigator.onLine) {
      setStatus("Saved offline on this device");
      return;
    }
    try {
      let response = await fetch(`${API}/api/workspaces/${encodeURIComponent(workspaceId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: { ...nextState, updatedBy: deviceName }, expectedVersion: versionRef.current })
      });

      if (response.status === 409) {
        // Conflict strategy: fetch latest version, then submit this device's latest complete draft.
        const latest = await response.json();
        versionRef.current = latest.current.version;
        setVersion(latest.current.version);
        response = await fetch(`${API}/api/workspaces/${encodeURIComponent(workspaceId)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            state: { ...nextState, updatedBy: deviceName },
            expectedVersion: latest.current.version
          })
        });
        setRemoteNotice("A simultaneous edit was detected. Your latest complete draft was saved as the next version.");
      }
      if (!response.ok) throw new Error("Save failed");
      const result = await response.json();
      setVersion(result.version);
      versionRef.current = result.version;
      setConnected(true);
      setDirty(false);
      dirtyRef.current = false;
      setStatus("Saved to cloud");
      setLastSaved(result.updatedAt);
      localStorage.removeItem(localKey);
    } catch {
      setConnected(false);
      setStatus("Saved offline — will retry when connected");
    }
  }, [workspaceId, localKey, deviceName]);

  const update = (patch) => {
    const next = { ...stateRef.current, ...patch };
    setState(next);
    stateRef.current = next;
    setDirty(true);
    dirtyRef.current = true;
    localStorage.setItem(localKey, JSON.stringify({ state: next, savedAt: new Date().toISOString() }));
    setStatus("Changes detected...");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveNow(next), 700);
  };

  const toggleComponent = (name) => {
    const current = state.selectedComponents || [];
    update({ selectedComponents: current.includes(name)
      ? current.filter(x => x !== name) : [...current, name] });
  };

  const markAction = (name) => {
    const actions = state.completedActions || [];
    update({ completedActions: actions.includes(name)
      ? actions.filter(x => x !== name) : [...actions, name] });
  };

  const switchTab = (tab) => update({ activeTab: tab });
  const handleScroll = (event) => {
    const value = Math.round(event.currentTarget.scrollTop);
    if (Math.abs(value - (stateRef.current.scrollPosition || 0)) > 100) {
      update({ scrollPosition: value });
    }
  };

  const restoreScroll = (node) => {
    if (node && state.scrollPosition) node.scrollTop = state.scrollPosition;
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">S</span><span>StateSync</span></div>
        <div className="top-actions">
          <span className={`connection ${connected ? "online" : "offline"}`}>
            <i /> {connected ? "Cloud connected" : "Local / offline"}
          </span>
          <select value={deviceName} onChange={e => setDeviceName(e.target.value)} aria-label="Device name">
            <option>Device A</option><option>Device B</option><option>Tablet</option><option>Laptop</option>
          </select>
        </div>
      </header>

      <main className="layout">
        <aside className="sidebar">
          <div className="side-label">WORKSPACE</div>
          <label className="field-label" htmlFor="workspace">Workspace ID</label>
          <input id="workspace" value={workspaceId} onChange={e => setWorkspaceId(e.target.value.trim() || "team-demo")} />
          <p className="hint">Use the same ID on both devices.</p>
          <div className="side-label section-label">WORKFLOW</div>
          {stages.map((stage, index) => (
            <button key={stage} className={`stage ${state.stage === stage ? "active" : ""}`}
              onClick={() => update({ stage })}>
              <span className="stage-num">0{index + 1}</span>{stage}
            </button>
          ))}
          <div className="side-bottom">
            <div className="side-label">RECOVERY STATUS</div>
            <strong>{status}</strong>
            <small>{lastSaved ? `Last cloud save: ${new Date(lastSaved).toLocaleTimeString()}` : "Waiting for first save"}</small>
          </div>
        </aside>

        <section className="content" onScroll={handleScroll} ref={restoreScroll}>
          <div className="eyebrow">CROSS-DEVICE WORKSPACE</div>
          <div className="heading-row">
            <div>
              <h1>Welcome back.</h1>
              <p className="subtitle">Your workspace is ready to continue.</p>
            </div>
            <button className="save-button" onClick={() => saveNow(stateRef.current)}>Save now</button>
          </div>

          <div className="status-banner">
            <span className="pulse" />
            <div><strong>{status}</strong><small>{remoteNotice || "Your edits are captured automatically."}</small></div>
          </div>

          <div className="tabs">
            {["Editor", "Preview", "Activity"].map(tab =>
              <button key={tab} className={state.activeTab === tab ? "tab active-tab" : "tab"}
                onClick={() => switchTab(tab)}>{tab}</button>
            )}
          </div>

          {state.activeTab === "Editor" && <div className="panel">
            <div className="panel-heading"><div><span className="eyebrow">IN PROGRESS</span><h2>Dashboard editor</h2></div><span className="draft-pill">Auto-save enabled</span></div>
            <label className="field-label">Workspace title</label>
            <input className="large-input" value={state.title} onChange={e => update({ title: e.target.value })} />
            <label className="field-label">Unfinished work / notes</label>
            <textarea rows="5" value={state.notes} onChange={e => update({ notes: e.target.value })} />
            <div className="two-col">
              <div>
                <label className="field-label">Selected components</label>
                <div className="component-list">
                  {["Chart", "Text", "Table", "Image", "Metric"].map(item =>
                    <button key={item} className={`component ${state.selectedComponents.includes(item) ? "chosen" : ""}`}
                      onClick={() => toggleComponent(item)}>{state.selectedComponents.includes(item) ? "✓ " : "+ "}{item}</button>
                  )}
                </div>
              </div>
              <div>
                <label className="field-label">Temporary calculation</label>
                <input value={state.calculations?.formula || ""} onChange={e => update({ calculations: { ...state.calculations, formula: e.target.value } })} />
                <div className="calc-note">This draft calculation is also part of the saved state.</div>
              </div>
            </div>
          </div>}

          {state.activeTab === "Preview" && <div className="panel preview">
            <span className="eyebrow">LIVE PREVIEW</span><h2>{state.title}</h2><p>{state.notes}</p>
            <div className="preview-grid">{(state.selectedComponents || []).map(c => <div className="preview-card" key={c}><span>{c}</span><strong>{c === "Metric" ? "1,248" : c === "Chart" ? "Activity chart" : c === "Table" ? "Data table" : c === "Image" ? "Image block" : "Text block"}</strong></div>)}</div>
          </div>}

          {state.activeTab === "Activity" && <div className="panel">
            <span className="eyebrow">RECOVERY CHECKLIST</span><h2>Workflow progress</h2>
            {["Created workspace", "Added dashboard components", "Wrote draft notes", "Reviewed preview"].map(item =>
              <label className="check-row" key={item}><input type="checkbox" checked={(state.completedActions || []).includes(item)} onChange={() => markAction(item)} />{item}</label>
            )}
            <p className="hint">These partially completed actions are restored with your workspace.</p>
          </div>}

          <div className="bottom-grid">
            <div className="mini-card"><span className="eyebrow">CURRENT STAGE</span><strong>{state.stage}</strong><small>Workflow position is preserved.</small></div>
            <div className="mini-card"><span className="eyebrow">SELECTED ITEMS</span><strong>{state.selectedComponents.length}</strong><small>Components restored from saved state.</small></div>
            <div className="mini-card"><span className="eyebrow">SYNC VERSION</span><strong>v{version}</strong><small>Shared workspace revision.</small></div>
          </div>
          <footer>StateSync demo · Workspace state is stored in the shared backend and cached locally for offline recovery.</footer>
        </section>
      </main>
    </div>
  );
}
