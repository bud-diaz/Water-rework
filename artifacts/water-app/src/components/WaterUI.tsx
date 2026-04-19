import { useState, useCallback, useRef, useEffect } from "react";

type AgentId = "RIVER" | "OCEAN" | "SEA" | "RAIN" | "LAKE";
type NetworkState = "OFF" | "READ_ONLY";
type DriveMode = "Focus" | "Deep" | "Fast" | "Stealth";
type ChatTab = "single" | "routed" | "control";

interface Project { id: string; label: string; }
interface ChatMessage { role: "user" | "ai" | "sys"; text: string; agent?: AgentId; tab?: ChatTab; }

const AGENTS: AgentId[] = ["RIVER", "OCEAN", "SEA", "RAIN", "LAKE"];
const AGENT_COLORS: Record<AgentId, string> = {
  RIVER: "#4fc3f7",
  OCEAN: "#b39ddb",
  SEA:   "#80cbc4",
  RAIN:  "#ffcc80",
  LAKE:  "#a5d6a7",
};
const AGENT_DESC: Record<AgentId, string> = {
  RIVER: "Coordinator",
  OCEAN: "Creative",
  SEA:   "Marketing",
  RAIN:  "Operations",
  LAKE:  "Technical",
};

const YELLOW = "#f5c518";
const RED_ACCENT = "#ff3333";
const PROJECT_COLOR = "#7c8cf8";
const PROJECT_ORBIT = 82;

interface NodeData {
  id: string; label: string;
  type: "core" | "root" | "agent" | "memory" | "settings" | "sub";
  color?: string; children?: NodeData[]; description?: string;
}

const ROOT_NODES: NodeData[] = [
  { id: "agents", label: "Agents", type: "root", description: "RIVER ecosystem", children: [
    { id: "RIVER", label: "RIVER", type: "agent", color: AGENT_COLORS.RIVER, description: "Coordinator / Strategist" },
    { id: "OCEAN", label: "OCEAN", type: "agent", color: AGENT_COLORS.OCEAN, description: "Creative & Narrative" },
    { id: "SEA",   label: "SEA",   type: "agent", color: AGENT_COLORS.SEA,   description: "Marketing & Growth" },
    { id: "RAIN",  label: "RAIN",  type: "agent", color: AGENT_COLORS.RAIN,  description: "Operations & Revenue" },
    { id: "LAKE",  label: "LAKE",  type: "agent", color: AGENT_COLORS.LAKE,  description: "Technical & Infra" },
  ]},
  { id: "memory", label: "Memory", type: "root", description: "4-layer memory", children: [
    { id: "mem-session", label: "Session", type: "memory", description: "Turn-by-turn context" },
    { id: "mem-project", label: "Project",  type: "memory", description: "Project-scoped" },
    { id: "mem-global",  label: "Global",   type: "memory", description: "Reusable prefs" },
    { id: "mem-agent",   label: "Agent",    type: "memory", description: "Per-specialist" },
  ]},
  { id: "models", label: "Models", type: "root", description: "Ollama management", children: [
    { id: "mod-installed",  label: "Installed",  type: "sub", description: "Active local models" },
    { id: "mod-available",  label: "Available",  type: "sub", description: "Catalog & pull queue" },
    { id: "mod-assignment", label: "Assignment", type: "sub", description: "Per-agent binding" },
  ]},
  { id: "projects", label: "Projects", type: "root", description: "Workspaces", children: [
    { id: "proj-new",       label: "+ New",      type: "sub", description: "Create project" },
    { id: "proj-tasks",     label: "Tasks",      type: "sub", description: "Task tracking" },
    { id: "proj-artifacts", label: "Artifacts",  type: "sub", description: "Generated outputs" },
  ]},
  { id: "settings", label: "Settings", type: "root", description: "Configuration", children: [
    { id: "set-general",       label: "General",       type: "settings", description: "Theme, boot, clock" },
    { id: "set-persona",       label: "Persona",       type: "settings", description: "Personality profile" },
    { id: "set-models",        label: "Models",        type: "settings", description: "Model management" },
    { id: "set-river",         label: "RIVER",         type: "settings", description: "Routing & agents" },
    { id: "set-storage",       label: "Storage",       type: "settings", description: "Portable path" },
    { id: "set-conversations", label: "Conversations", type: "settings", description: "Session mgmt" },
    { id: "set-advanced",      label: "Advanced",      type: "settings", description: "Network & audit" },
  ]},
  { id: "coding", label: "Coding", type: "root", description: "Dev workspace", children: [
    { id: "code-assistant",  label: "Assistant",  type: "sub", description: "Coding & review" },
    { id: "code-tasks",      label: "Tasks",      type: "sub", description: "Project tasks" },
    { id: "code-scratchpad", label: "Scratchpad", type: "sub", description: "Local drafts" },
  ]},
  { id: "notepad", label: "Notepad", type: "root", description: "Encrypted scratchpad", children: [
    { id: "note-locked",   label: "Locked",   type: "sub", description: "PIN-gated access" },
    { id: "note-entries",  label: "Entries",  type: "sub", description: "Encrypted notes" },
    { id: "note-settings", label: "Security", type: "sub", description: "PIN & attempts" },
  ]},
];

const ROOT_ANGLES = [0, 51.4, 102.8, 154.2, 205.7, 257.1, 308.5];
const ROOT_RADIUS = 220;
const CHILD_RADIUS = 115;
const PROJECTS_IDX = 3;

function polarToXY(deg: number, r: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: Math.cos(rad) * r, y: Math.sin(rad) * r };
}
function nodeColor(node: NodeData, accent: string) {
  if (node.type === "agent" && node.color) return node.color;
  return accent;
}

export function WaterUI() {
  const [networkState, setNetworkState] = useState<NetworkState>("OFF");
  const [driveMode, setDriveMode] = useState<DriveMode>("Deep");
  const [selectedRoot, setSelectedRoot] = useState<string | null>(null);
  const [selectedChild, setSelectedChild] = useState<string | null>(null);
  const [graphPath, setGraphPath] = useState<string[]>([]);
  const [depth, setDepth] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Chat
  const [showChat, setShowChat] = useState(false);
  const [chatTab, setChatTab] = useState<ChatTab>("routed");
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [routingState, setRoutingState] = useState<"idle" | "routing" | "responding">("idle");
  const [routingTo, setRoutingTo] = useState<AgentId | null>(null);
  const [singleAgent, setSingleAgent] = useState<AgentId>("RIVER");
  const [controlBroadcast, setControlBroadcast] = useState(false);
  const [agentStatus, setAgentStatus] = useState<Record<AgentId, "idle" | "active">>(
    { RIVER: "idle", OCEAN: "idle", SEA: "idle", RAIN: "idle", LAKE: "idle" }
  );
  const chatRef = useRef<HTMLDivElement>(null);

  // Projects
  const [projects, setProjects] = useState<Project[]>([
    { id: "proj-water", label: "WATER" },
  ]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>("proj-water");
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");

  // Drag / pan
  const graphRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const dragMovedRef = useRef(false);

  useEffect(() => {
    const el = graphRef.current;
    if (!el) return;
    const onDown = (e: PointerEvent) => {
      isDraggingRef.current = true;
      dragMovedRef.current = false;
      dragStartRef.current = { x: e.clientX - panRef.current.x, y: e.clientY - panRef.current.y };
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const nx = e.clientX - dragStartRef.current.x;
      const ny = e.clientY - dragStartRef.current.y;
      if (Math.abs(nx - panRef.current.x) > 4 || Math.abs(ny - panRef.current.y) > 4) dragMovedRef.current = true;
      panRef.current = { x: nx, y: ny };
      setPan({ x: nx, y: ny });
    };
    const onUp = () => { isDraggingRef.current = false; };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const airlock = networkState === "READ_ONLY";
  const accent = airlock ? RED_ACCENT : YELLOW;
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const killSwitch = useCallback(() => setNetworkState("OFF"), []);
  const toggleNetwork = useCallback(() => setNetworkState((s) => (s === "OFF" ? "READ_ONLY" : "OFF")), []);

  const drillInto = useCallback((nodeId: string) => {
    if (dragMovedRef.current || isTransitioning) return;
    // Creating new project from the "proj-new" child
    if (nodeId === "proj-new") { setShowNewProject(true); return; }
    setIsTransitioning(true);
    setTimeout(() => {
      if (depth === 0) {
        setSelectedRoot(nodeId); setSelectedChild(null);
        setGraphPath([nodeId]); setDepth(1);
      } else if (depth === 1) {
        setSelectedChild(nodeId);
        setGraphPath((p) => [...p, nodeId]); setDepth(2);
      }
      setIsTransitioning(false);
    }, 300);
  }, [depth, isTransitioning]);

  const drillOut = useCallback(() => {
    if (dragMovedRef.current || isTransitioning || depth === 0) return;
    setIsTransitioning(true);
    setTimeout(() => {
      if (depth === 2) {
        setSelectedChild(null); setGraphPath((p) => p.slice(0, -1)); setDepth(1);
      } else {
        setSelectedRoot(null); setSelectedChild(null); setGraphPath([]); setDepth(0);
      }
      setIsTransitioning(false);
    }, 300);
  }, [depth, isTransitioning]);

  const selectProject = useCallback((id: string) => {
    if (dragMovedRef.current) return;
    setActiveProjectId((cur) => (cur === id ? null : id));
  }, []);

  const createProject = useCallback(() => {
    const label = newProjectName.trim();
    if (!label) return;
    const id = `proj-${Date.now()}`;
    setProjects((p) => [...p, { id, label }]);
    setActiveProjectId(id);
    setNewProjectName("");
    setShowNewProject(false);
  }, [newProjectName]);

  // ── Send message ─────────────────────────────────────────────────────────
  const simulateResponse = useCallback((target: AgentId, tab: ChatTab) => {
    const responses: Record<AgentId, string> = {
      OCEAN: "Crafting a narrative arc that resonates...",
      SEA:   "Mapping distribution channels and audience vectors...",
      RAIN:  "Structuring the revenue model for maximum conversion...",
      LAKE:  "Architecting a clean, scalable solution...",
      RIVER: "Synthesizing cross-domain intelligence into a unified strategy...",
    };
    setRoutingTo(target);
    setAgentStatus((s) => ({ ...s, [target]: "active" }));
    setTimeout(() => {
      const ctx = activeProject ? ` [ctx: ${activeProject.label}]` : "";
      setChatMessages((m) => [...m, { role: "ai", text: `[${target}]${ctx} ${responses[target]}`, agent: target, tab }]);
      setRoutingState("idle");
      setRoutingTo(null);
      setAgentStatus((s) => ({ ...s, [target]: "idle" }));
    }, 1400);
  }, [activeProject]);

  const sendMessage = useCallback(() => {
    const msg = chatInput.trim();
    if (!msg) return;
    setChatInput("");
    setChatMessages((m) => [...m, { role: "user", text: msg, tab: chatTab }]);

    if (chatTab === "single") {
      setRoutingState("responding");
      simulateResponse(singleAgent, "single");
    } else if (chatTab === "routed") {
      setRoutingState("routing");
      const pick = (["OCEAN", "SEA", "RAIN", "LAKE"] as AgentId[])[Math.floor(Math.random() * 4)];
      setTimeout(() => { setRoutingState("responding"); simulateResponse(pick, "routed"); }, 700);
    } else {
      // broadcast
      if (controlBroadcast) {
        setRoutingState("responding");
        AGENTS.forEach((a, i) => setTimeout(() => simulateResponse(a, "control"), i * 600));
      } else {
        setRoutingState("responding");
        simulateResponse(singleAgent || "RIVER", "control");
      }
    }
  }, [chatInput, chatTab, singleAgent, controlBroadcast, simulateResponse]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chatMessages]);

  // ── Geometry ──────────────────────────────────────────────────────────────
  const svgSize = 660;
  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const projPos = polarToXY(ROOT_ANGLES[PROJECTS_IDX], ROOT_RADIUS);
  const projRootX = cx + projPos.x;
  const projRootY = cy + projPos.y;
  const activeRoot = selectedRoot ? ROOT_NODES.find((n) => n.id === selectedRoot) : null;

  const tabMessages = chatMessages.filter((m) => !m.tab || m.tab === chatTab || m.role === "user");

  return (
    <div style={{
      width: "100vw", height: "100vh",
      background: airlock ? "#080000" : "#000",
      display: "flex", flexDirection: "column",
      fontFamily: "'JetBrains Mono', monospace",
      overflow: "hidden", color: "#fff",
      transition: "background 0.4s ease",
    }} data-testid="water-root">

      {/* Airlock Banner */}
      {airlock && (
        <div style={{
          background: "rgba(255,30,30,0.08)", borderBottom: "1px solid rgba(255,30,30,0.25)",
          color: RED_ACCENT, textAlign: "center", fontSize: "10px", fontWeight: 700,
          letterSpacing: "3px", padding: "5px 12px", display: "flex",
          alignItems: "center", justifyContent: "center", gap: "14px",
          animation: "airlockPulse 2s ease-in-out infinite",
        }}>
          <Dot color={RED_ACCENT} pulse /> NETWORK ACTIVE — AIRLOCK MODE <Dot color={RED_ACCENT} pulse />
        </div>
      )}

      {/* Header */}
      <header style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "9px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)",
        background: "rgba(0,0,0,0.7)", backdropFilter: "blur(10px)", flexShrink: 0, zIndex: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "20px", fontWeight: 700, color: accent, transition: "color 0.3s" }}>W</span>
          <span style={{ fontSize: "13px", fontWeight: 600, color: "rgba(255,255,255,0.7)", letterSpacing: "3px" }}>WATER</span>
          <span style={{ fontSize: "9px", color: "rgba(255,255,255,0.2)" }}>v0.9.1</span>
          {activeProject && (
            <span style={{
              fontSize: "9px", color: PROJECT_COLOR, border: `1px solid ${PROJECT_COLOR}44`,
              borderRadius: "3px", padding: "2px 7px", letterSpacing: "1px",
            }}>
              {activeProject.label}
            </span>
          )}
        </div>

        <div style={{ display: "flex", gap: "5px" }}>
          {(["Focus","Deep","Fast","Stealth"] as DriveMode[]).map((m) => (
            <button key={m} onClick={() => setDriveMode(m)} style={{
              background: "transparent", border: `1px solid ${driveMode===m ? accent : "rgba(255,255,255,0.1)"}`,
              color: driveMode===m ? accent : "rgba(255,255,255,0.35)", fontFamily: "inherit",
              fontSize: "9px", fontWeight: 600, letterSpacing: "1.5px", padding: "4px 10px",
              borderRadius: "3px", cursor: "pointer", transition: "all 0.2s",
            }}>{m}</button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
          <button onClick={toggleNetwork} style={{
            display: "flex", alignItems: "center", gap: "6px",
            background: airlock ? "rgba(255,30,30,0.08)" : "transparent",
            border: `1px solid ${accent}`, color: accent, fontFamily: "inherit",
            fontSize: "9px", fontWeight: 600, letterSpacing: "1.5px", padding: "4px 12px",
            borderRadius: "20px", cursor: "pointer", transition: "all 0.3s",
          }}>
            <span style={{ width:"6px", height:"6px", borderRadius:"50%", background: accent, flexShrink:0,
              animation: airlock ? "pulseDot 1s ease-in-out infinite" : "none" }} />
            {airlock ? "NETWORK ON" : "NETWORK OFF"}
          </button>
          {airlock && (
            <button onClick={killSwitch} style={{
              background: "transparent", border: `1px solid ${RED_ACCENT}`, color: RED_ACCENT,
              fontFamily: "inherit", fontSize: "9px", fontWeight: 700, letterSpacing: "1px",
              padding: "4px 10px", borderRadius: "3px", cursor: "pointer",
            }}>✕ KILL</button>
          )}
          <button onClick={() => setShowChat((s) => !s)} style={{
            background: showChat ? `${accent}18` : "transparent",
            border: `1px solid ${accent}`, color: accent, fontFamily: "inherit",
            fontSize: "9px", fontWeight: 600, letterSpacing: "1.5px", padding: "4px 10px",
            borderRadius: "3px", cursor: "pointer",
          }}>{showChat ? "HIDE" : "CHAT"}</button>
        </div>
      </header>

      {/* Body */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

        {/* Graph */}
        <div
          ref={graphRef}
          style={{
            flex: 1, overflow: "hidden", position: "relative",
            cursor: isDraggingRef.current ? "grabbing" : "grab",
            userSelect: "none",
          }}
          data-testid="graph-area"
        >
          {/* Back button */}
          {depth > 0 && (
            <button onClick={drillOut} style={{
              position: "absolute", top: "14px", left: "18px", zIndex: 5,
              background: "transparent", border: `1px solid ${accent}`, color: accent,
              fontFamily: "inherit", fontSize: "10px", fontWeight: 600,
              letterSpacing: "1px", padding: "4px 10px", borderRadius: "3px", cursor: "pointer",
            }}>
              ← {graphPath.length > 1 ? graphPath[graphPath.length-2].toUpperCase() : "SURFACE"}
            </button>
          )}

          {/* Breadcrumb */}
          {depth > 0 && (
            <div style={{
              position: "absolute", top: "16px", left: "50%", transform: "translateX(-50%)",
              fontSize: "9px", letterSpacing: "1px", color: "rgba(255,255,255,0.3)", zIndex: 5,
            }}>
              {graphPath.map((p, i) => (
                <span key={p}>
                  {i > 0 && <span style={{ margin: "0 5px", color: "rgba(255,255,255,0.2)" }}>/</span>}
                  <span style={{ color: accent }}>{p.toUpperCase()}</span>
                </span>
              ))}
            </div>
          )}

          {/* New project input */}
          {showNewProject && (
            <div style={{
              position: "absolute", bottom: "60px", left: "50%", transform: "translateX(-50%)",
              background: "#0d0d0d", border: `1px solid ${PROJECT_COLOR}`,
              borderRadius: "6px", padding: "12px 14px", zIndex: 20,
              display: "flex", gap: "8px", alignItems: "center",
            }}>
              <input
                autoFocus
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") createProject(); if (e.key === "Escape") setShowNewProject(false); }}
                placeholder="Project name..."
                style={{
                  background: "transparent", border: `1px solid ${PROJECT_COLOR}44`,
                  borderRadius: "3px", color: "#fff", fontFamily: "inherit", fontSize: "11px",
                  padding: "5px 9px", outline: "none", width: "180px",
                }}
              />
              <button onClick={createProject} style={{
                background: PROJECT_COLOR, border: "none", borderRadius: "3px",
                color: "#000", fontFamily: "inherit", fontSize: "10px", fontWeight: 700,
                padding: "5px 12px", cursor: "pointer",
              }}>CREATE</button>
              <button onClick={() => setShowNewProject(false)} style={{
                background: "transparent", border: `1px solid rgba(255,255,255,0.12)`,
                borderRadius: "3px", color: "rgba(255,255,255,0.4)", fontFamily: "inherit",
                fontSize: "10px", padding: "5px 8px", cursor: "pointer",
              }}>✕</button>
            </div>
          )}

          {/* + New project button */}
          {depth === 0 && (
            <button onClick={() => { if (!dragMovedRef.current) setShowNewProject(true); }} style={{
              position: "absolute", bottom: "60px", right: "20px", zIndex: 5,
              background: "transparent", border: `1px solid ${PROJECT_COLOR}`,
              color: PROJECT_COLOR, fontFamily: "inherit", fontSize: "9px", fontWeight: 700,
              letterSpacing: "1px", padding: "5px 11px", borderRadius: "3px", cursor: "pointer",
            }}>+ PROJECT</button>
          )}

          {/* Pan + Zoom wrapper */}
          <div style={{
            transform: `translate(${pan.x}px, ${pan.y}px)`,
            transition: isDraggingRef.current ? "none" : "transform 0.1s ease",
            width: "100%", height: "100%",
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          }}>
            <div style={{
              transform: isTransitioning
                ? depth === 0 ? "scale(0.84) translateZ(-80px)" : "scale(1.06) translateZ(30px)"
                : "scale(1) translateZ(0px)",
              opacity: isTransitioning ? 0.45 : 1,
              transition: "transform 0.32s cubic-bezier(0.25,0.46,0.45,0.94), opacity 0.32s ease",
              transformStyle: "preserve-3d",
            }}>
              <svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`} style={{ overflow: "visible" }}>
                <defs>
                  <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={accent} stopOpacity="0.2" />
                    <stop offset="100%" stopColor={accent} stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="projGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={PROJECT_COLOR} stopOpacity="0.25" />
                    <stop offset="100%" stopColor={PROJECT_COLOR} stopOpacity="0" />
                  </radialGradient>
                  <filter id="glow">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                  <filter id="strongGlow">
                    <feGaussianBlur stdDeviation="5" result="blur" />
                    <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                  <filter id="projNodeGlow">
                    <feGaussianBlur stdDeviation="3.5" result="blur" />
                    <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                </defs>

                {/* ── DEPTH 0 edges ─────────────────────────────── */}
                {depth === 0 && ROOT_NODES.map((node, i) => {
                  const pos = polarToXY(ROOT_ANGLES[i], ROOT_RADIUS);
                  return <line key={`e-${node.id}`}
                    x1={cx} y1={cy} x2={cx+pos.x} y2={cy+pos.y}
                    stroke={accent} strokeWidth="0.8" strokeOpacity="0.18" strokeDasharray="4 7" />;
                })}

                {/* ── Project web edges (depth 0) ───────────────── */}
                {depth === 0 && projects.map((proj, i) => {
                  const n = projects.length;
                  const angle = (360 / Math.max(n,1)) * i;
                  const pp = polarToXY(angle, PROJECT_ORBIT);
                  const px = projRootX + pp.x, py = projRootY + pp.y;
                  const isActive = proj.id === activeProjectId;
                  return (
                    <g key={`proj-edge-${proj.id}`}>
                      <line x1={projRootX} y1={projRootY} x2={px} y2={py}
                        stroke={PROJECT_COLOR} strokeWidth={isActive ? 1.2 : 0.7}
                        strokeOpacity={isActive ? 0.7 : 0.35} strokeDasharray="3 5" />
                      {/* Cross edges between adjacent project nodes for web feel */}
                      {n > 2 && (() => {
                        const nextAngle = (360 / n) * ((i+1) % n);
                        const np = polarToXY(nextAngle, PROJECT_ORBIT);
                        return <line x1={px} y1={py}
                          x2={projRootX+np.x} y2={projRootY+np.y}
                          stroke={PROJECT_COLOR} strokeWidth="0.5" strokeOpacity="0.2" />;
                      })()}
                    </g>
                  );
                })}

                {/* ── DEPTH 1 edges ─────────────────────────────── */}
                {depth === 1 && activeRoot?.children?.map((child, i) => {
                  const angle = (360/(activeRoot.children?.length||1))*i;
                  const pos = polarToXY(angle, CHILD_RADIUS);
                  const c = nodeColor(child, accent);
                  return <line key={`ce-${child.id}`}
                    x1={cx} y1={cy} x2={cx+pos.x} y2={cy+pos.y}
                    stroke={c} strokeWidth="0.8" strokeOpacity="0.3" strokeDasharray="4 6" />;
                })}

                {/* ── Routing pulse ─────────────────────────────── */}
                {routingState !== "idle" && depth === 0 && (
                  <circle cx={cx} cy={cy} r="6" fill={accent} filter="url(#glow)">
                    <animate attributeName="r" values="6;10;6" dur="0.7s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="1;0.5;1" dur="0.7s" repeatCount="indefinite" />
                  </circle>
                )}

                {/* ── Core node ────────────────────────────────── */}
                <circle cx={cx} cy={cy} r="72" fill="url(#coreGlow)" />
                <circle cx={cx} cy={cy} r="44"
                  fill="#0a0a0a" stroke={accent} strokeWidth="2" filter="url(#strongGlow)"
                  style={{ cursor: depth > 0 ? "pointer" : "default" }}
                  onClick={drillOut} />
                <text x={cx} y={cy-4} textAnchor="middle" fill={accent} fontSize="12" fontWeight="700" fontFamily="monospace" letterSpacing="2">
                  {depth===0 ? "CORE" : depth===1 ? activeRoot?.label?.toUpperCase() : selectedChild?.split("-").pop()?.toUpperCase()}
                </text>
                <text x={cx} y={cy+11} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="7.5" fontFamily="monospace">
                  {routingState==="routing" ? "ROUTING..." : routingState==="responding" ? "RESPONDING" : driveMode.toUpperCase()}
                </text>

                {/* ── Root nodes (depth 0) ─────────────────────── */}
                {depth === 0 && ROOT_NODES.map((node, i) => {
                  const pos = polarToXY(ROOT_ANGLES[i], ROOT_RADIUS);
                  const nx = cx+pos.x, ny = cy+pos.y;
                  const isProj = node.id === "projects";
                  return (
                    <g key={node.id} style={{ cursor:"pointer" }}
                      onClick={() => drillInto(node.id)}>
                      <circle cx={nx} cy={ny} r="31" fill="#0a0a0a"
                        stroke={isProj ? PROJECT_COLOR : accent}
                        strokeWidth="1.5" strokeOpacity="0.7" filter="url(#glow)" />
                      <text x={nx} y={ny-2} textAnchor="middle" fill="white" fontSize="9.5" fontWeight="600" fontFamily="monospace">
                        {node.label}
                      </text>
                      <text x={nx} y={ny+11} textAnchor="middle" fill="rgba(255,255,255,0.3)" fontSize="7" fontFamily="monospace">
                        {isProj ? `${projects.length} proj` : `${node.children?.length||0} nodes`}
                      </text>
                    </g>
                  );
                })}

                {/* ── Project satellite nodes (depth 0) ────────── */}
                {depth === 0 && projects.map((proj, i) => {
                  const n = projects.length;
                  const angle = (360/Math.max(n,1))*i;
                  const pp = polarToXY(angle, PROJECT_ORBIT);
                  const px = projRootX+pp.x, py = projRootY+pp.y;
                  const isActive = proj.id === activeProjectId;
                  return (
                    <g key={proj.id} style={{ cursor:"pointer" }}
                      onClick={() => selectProject(proj.id)}>
                      {isActive && (
                        <circle cx={px} cy={py} r="22" fill="none"
                          stroke={PROJECT_COLOR} strokeWidth="1.5" strokeOpacity="0.5">
                          <animate attributeName="r" values="20;28" dur="1.5s" repeatCount="indefinite" />
                          <animate attributeName="opacity" values="0.6;0" dur="1.5s" repeatCount="indefinite" />
                        </circle>
                      )}
                      <circle cx={px} cy={py} r="20" fill={isActive ? `${PROJECT_COLOR}18` : "#0a0a0a"}
                        stroke={PROJECT_COLOR} strokeWidth={isActive ? 1.8 : 1}
                        strokeOpacity={isActive ? 1 : 0.5} filter="url(#projNodeGlow)" />
                      <text x={px} y={py+4} textAnchor="middle" fill={PROJECT_COLOR}
                        fontSize={proj.label.length > 6 ? "7" : "8"} fontWeight="700" fontFamily="monospace">
                        {proj.label.length > 8 ? proj.label.slice(0,7)+"…" : proj.label}
                      </text>
                    </g>
                  );
                })}

                {/* ── Child nodes (depth 1) ────────────────────── */}
                {depth === 1 && activeRoot?.children?.map((child, i) => {
                  const n = activeRoot.children?.length || 1;
                  const angle = (360/n)*i;
                  const pos = polarToXY(angle, CHILD_RADIUS);
                  const nx = cx+pos.x, ny = cy+pos.y;
                  const c = nodeColor(child, accent);
                  const isRouting = routingTo === child.id;
                  return (
                    <g key={child.id} style={{ cursor:"pointer" }}
                      onClick={() => drillInto(child.id)}>
                      {isRouting && (
                        <circle cx={nx} cy={ny} r="28" fill="none" stroke={c} strokeWidth="1">
                          <animate attributeName="r" values="26;40" dur="1.1s" repeatCount="indefinite" />
                          <animate attributeName="opacity" values="0.7;0" dur="1.1s" repeatCount="indefinite" />
                        </circle>
                      )}
                      <circle cx={nx} cy={ny} r="27" fill="#0a0a0a"
                        stroke={c} strokeWidth={isRouting ? 2.2 : 1.4}
                        strokeOpacity={isRouting ? 1 : 0.7}
                        filter={isRouting ? "url(#strongGlow)" : "url(#glow)"} />
                      <text x={nx} y={ny-2} textAnchor="middle" fill={c} fontSize="9" fontWeight="700" fontFamily="monospace">
                        {child.label}
                      </text>
                      <text x={nx} y={ny+10} textAnchor="middle" fill="rgba(255,255,255,0.3)" fontSize="6.5" fontFamily="monospace">
                        {child.description?.split(" ").slice(0,2).join(" ")}
                      </text>
                    </g>
                  );
                })}

                {/* ── Depth 2 info ─────────────────────────────── */}
                {depth === 2 && selectedChild && (() => {
                  const cData = activeRoot?.children?.find((c) => c.id === selectedChild);
                  return cData ? (
                    <>
                      <text x={cx} y={cy+68} textAnchor="middle" fill="rgba(255,255,255,0.45)" fontSize="11" fontFamily="monospace">
                        {cData.description}
                      </text>
                      <text x={cx} y={cy+86} textAnchor="middle" fill={accent} fontSize="8.5" fontFamily="monospace">
                        CLICK CORE TO GO BACK
                      </text>
                    </>
                  ) : null;
                })()}
              </svg>
            </div>

            {/* Depth pips */}
            <div style={{ display:"flex", gap:"8px", marginTop:"14px" }}>
              {[0,1,2].map((d) => (
                <span key={d} style={{
                  width:"28px", height:"2px", borderRadius:"2px",
                  background: d<=depth ? accent : "rgba(255,255,255,0.12)",
                  transition:"background 0.3s",
                }} />
              ))}
            </div>

            {/* Status bar */}
            <div style={{
              marginTop:"10px", padding:"5px 14px",
              border:"1px solid rgba(255,255,255,0.05)", borderRadius:"4px",
              background:"rgba(255,255,255,0.02)", fontSize:"10px",
              color:"rgba(255,255,255,0.35)", fontFamily:"monospace",
            }}>
              DEPTH {depth} &nbsp;·&nbsp; {graphPath.length ? graphPath.join(" › ") : "SURFACE"} &nbsp;·&nbsp;
              <span style={{ color: accent }}>{networkState}</span>
              {activeProject && <span style={{ color: PROJECT_COLOR }}> &nbsp;·&nbsp; {activeProject.label}</span>}
              {routingTo && <span> &nbsp;·&nbsp; → <span style={{ color: AGENT_COLORS[routingTo] }}>{routingTo}</span></span>}
            </div>
          </div>
        </div>

        {/* ── Chat panel ──────────────────────────────────────── */}
        {showChat && (
          <div style={{
            width:"340px", flexShrink:0, display:"flex", flexDirection:"column",
            borderLeft:"1px solid rgba(255,255,255,0.06)", background:"rgba(5,5,5,0.85)",
          }}>
            {/* Tabs */}
            <div style={{ display:"flex", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>
              {(["single","routed","control"] as ChatTab[]).map((t) => (
                <button key={t} onClick={() => setChatTab(t)} style={{
                  flex:1, background: chatTab===t ? `${accent}10` : "transparent",
                  border:"none", borderBottom: chatTab===t ? `2px solid ${accent}` : "2px solid transparent",
                  color: chatTab===t ? accent : "rgba(255,255,255,0.35)",
                  fontFamily:"inherit", fontSize:"9px", fontWeight:700,
                  letterSpacing:"1.5px", padding:"10px 0", cursor:"pointer",
                  textTransform:"uppercase",
                }}>
                  {t==="single" ? "Single" : t==="routed" ? "Routed" : "Control Rm"}
                </button>
              ))}
            </div>

            {/* Context + agent picker */}
            <div style={{
              padding:"8px 12px", borderBottom:"1px solid rgba(255,255,255,0.05)",
              display:"flex", gap:"6px", alignItems:"center", flexWrap:"wrap",
            }}>
              {activeProject && (
                <span style={{
                  fontSize:"8px", color: PROJECT_COLOR, border:`1px solid ${PROJECT_COLOR}44`,
                  borderRadius:"3px", padding:"2px 6px", letterSpacing:"1px",
                }}>ctx: {activeProject.label}</span>
              )}
              {chatTab === "single" && AGENTS.map((a) => (
                <button key={a} onClick={() => setSingleAgent(a)} style={{
                  background: singleAgent===a ? `${AGENT_COLORS[a]}18` : "transparent",
                  border:`1px solid ${singleAgent===a ? AGENT_COLORS[a] : "rgba(255,255,255,0.1)"}`,
                  color: singleAgent===a ? AGENT_COLORS[a] : "rgba(255,255,255,0.3)",
                  fontFamily:"inherit", fontSize:"8px", fontWeight:700,
                  padding:"2px 8px", borderRadius:"3px", cursor:"pointer",
                }}>{a}</button>
              ))}
              {chatTab === "control" && (
                <button onClick={() => setControlBroadcast((b) => !b)} style={{
                  background: controlBroadcast ? `${accent}18` : "transparent",
                  border:`1px solid ${controlBroadcast ? accent : "rgba(255,255,255,0.1)"}`,
                  color: controlBroadcast ? accent : "rgba(255,255,255,0.3)",
                  fontFamily:"inherit", fontSize:"8px", fontWeight:700,
                  padding:"2px 8px", borderRadius:"3px", cursor:"pointer",
                }}>BROADCAST ALL</button>
              )}
            </div>

            {/* Agent roster (control tab only) */}
            {chatTab === "control" && (
              <div style={{
                padding:"8px 12px", borderBottom:"1px solid rgba(255,255,255,0.05)",
                display:"flex", flexDirection:"column", gap:"5px",
              }}>
                {AGENTS.map((a) => (
                  <div key={a} style={{ display:"flex", alignItems:"center", gap:"8px" }}
                    onClick={() => { if (!controlBroadcast) setSingleAgent(a); }}>
                    <span style={{
                      width:"6px", height:"6px", borderRadius:"50%",
                      background: agentStatus[a]==="active" ? AGENT_COLORS[a] : "rgba(255,255,255,0.15)",
                      flexShrink:0,
                      animation: agentStatus[a]==="active" ? "pulseDot 0.8s ease-in-out infinite" : "none",
                    }} />
                    <span style={{ color: AGENT_COLORS[a], fontSize:"9px", fontWeight:700, width:"44px" }}>{a}</span>
                    <span style={{ color:"rgba(255,255,255,0.3)", fontSize:"8px" }}>{AGENT_DESC[a]}</span>
                    <span style={{
                      marginLeft:"auto", fontSize:"7px", letterSpacing:"1px",
                      color: agentStatus[a]==="active" ? AGENT_COLORS[a] : "rgba(255,255,255,0.2)",
                    }}>{agentStatus[a].toUpperCase()}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Messages */}
            <div ref={chatRef} style={{
              flex:1, overflowY:"auto", padding:"10px", display:"flex",
              flexDirection:"column", gap:"8px",
              scrollbarWidth:"thin", scrollbarColor:"rgba(255,255,255,0.08) transparent",
            }}>
              {chatMessages.length === 0 && (
                <div style={{ height:"100%", display:"flex", alignItems:"center", justifyContent:"center" }}>
                  <span style={{ color:"rgba(255,255,255,0.18)", fontSize:"11px" }}>
                    {chatTab==="single" ? `Direct to ${singleAgent}` : chatTab==="routed" ? "RIVER routes your message" : "Monitor all agents"}
                  </span>
                </div>
              )}
              {chatMessages
                .filter((m) => chatTab==="control" || !m.tab || m.tab===chatTab || m.role==="user")
                .map((msg, i) => {
                  const agColor = msg.agent ? AGENT_COLORS[msg.agent] : accent;
                  return (
                    <div key={i} style={{
                      padding:"8px 10px", borderRadius:"3px",
                      borderLeft:`2px solid ${msg.role==="ai" ? agColor : "transparent"}`,
                      background:"rgba(255,255,255,0.02)",
                    }}>
                      <div style={{ fontSize:"8px", fontWeight:700, letterSpacing:"2px", marginBottom:"4px",
                        color: msg.role==="ai" ? agColor : "rgba(255,255,255,0.35)" }}>
                        {msg.role==="ai" ? (msg.agent || "AI") : "YOU"}
                      </div>
                      <div style={{ fontSize:"11px", color:"rgba(255,255,255,0.7)", lineHeight:1.5 }}>{msg.text}</div>
                    </div>
                  );
                })}
              {routingState !== "idle" && (
                <div style={{ padding:"8px 10px", borderRadius:"3px", borderLeft:`2px solid ${accent}`, background:"rgba(255,255,255,0.02)" }}>
                  <div style={{ fontSize:"8px", fontWeight:700, letterSpacing:"2px", marginBottom:"4px", color:accent }}>SYS</div>
                  <div style={{ fontSize:"11px", color:"rgba(255,255,255,0.5)", display:"flex", alignItems:"center", gap:"5px" }}>
                    {routingState==="routing" ? "RIVER analyzing intent" : `${routingTo} responding`}
                    <TypingDots />
                  </div>
                </div>
              )}
            </div>

            {/* Input */}
            <div style={{ display:"flex", gap:"6px", padding:"10px", borderTop:"1px solid rgba(255,255,255,0.06)" }}>
              <input
                style={{
                  flex:1, background:"rgba(255,255,255,0.04)",
                  border:`1px solid ${accent}33`, borderRadius:"3px",
                  color:"#fff", fontFamily:"inherit", fontSize:"11px", padding:"7px 9px", outline:"none",
                }}
                placeholder={chatTab==="single" ? `Message ${singleAgent}...` : chatTab==="routed" ? "Route via RIVER..." : "Control room..."}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key==="Enter" && sendMessage()}
              />
              <button onClick={sendMessage} style={{
                width:"34px", height:"34px", borderRadius:"3px", border:"none",
                background: accent, color:"#000", fontSize:"15px", fontWeight:700, cursor:"pointer", flexShrink:0,
              }}>→</button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes airlockPulse { 0%,100%{background:rgba(255,30,30,0.08)} 50%{background:rgba(255,30,30,0.16)} }
        @keyframes pulseDot { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.3;transform:scale(0.6)} }
        @keyframes dotBounce { 0%,100%{transform:translateY(0);opacity:0.35} 50%{transform:translateY(-4px);opacity:1} }
      `}</style>
    </div>
  );
}

function Dot({ color, pulse }: { color: string; pulse?: boolean }) {
  return <span style={{
    width:"6px", height:"6px", borderRadius:"50%", background: color, display:"inline-block",
    animation: pulse ? "pulseDot 1.2s ease-in-out infinite" : "none",
  }} />;
}

function TypingDots() {
  return <>
    {[0,1,2].map((i) => (
      <span key={i} style={{
        width:"4px", height:"4px", borderRadius:"50%", background:"rgba(255,255,255,0.4)", display:"inline-block",
        animation:"dotBounce 1s ease-in-out infinite", animationDelay:`${i*0.15}s`,
      }} />
    ))}
  </>;
}
