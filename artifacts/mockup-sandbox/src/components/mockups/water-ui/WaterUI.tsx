import { useState, useCallback, useRef, useEffect } from "react";
import "./water-ui.css";

type AgentId = "RIVER" | "OCEAN" | "SEA" | "RAIN" | "LAKE";
type NetworkState = "OFF" | "READ_ONLY";
type DriveMode = "Focus" | "Deep" | "Fast" | "Stealth";
type SettingsTab = "General" | "Persona" | "Models" | "RIVER" | "Storage" | "Conversations" | "Advanced";

interface NodeData {
  id: string;
  label: string;
  type: "core" | "root" | "agent" | "memory" | "settings" | "sub";
  color?: string;
  children?: NodeData[];
  description?: string;
}

const AGENT_COLORS: Record<AgentId, string> = {
  RIVER: "#4fc3f7",
  OCEAN: "#b39ddb",
  SEA:   "#80cbc4",
  RAIN:  "#ffcc80",
  LAKE:  "#a5d6a7",
};

const YELLOW = "#f5c518";
const RED_ACCENT = "#ff3333";
const DIM = "rgba(255,255,255,0.08)";

const ROOT_NODES: NodeData[] = [
  {
    id: "agents",
    label: "Agents",
    type: "root",
    description: "RIVER ecosystem & orchestration",
    children: [
      { id: "RIVER", label: "RIVER", type: "agent", color: AGENT_COLORS.RIVER, description: "Coordinator / Strategist" },
      { id: "OCEAN", label: "OCEAN", type: "agent", color: AGENT_COLORS.OCEAN, description: "Creative & Narrative" },
      { id: "SEA",   label: "SEA",   type: "agent", color: AGENT_COLORS.SEA,   description: "Marketing & Growth" },
      { id: "RAIN",  label: "RAIN",  type: "agent", color: AGENT_COLORS.RAIN,  description: "Operations & Revenue" },
      { id: "LAKE",  label: "LAKE",  type: "agent", color: AGENT_COLORS.LAKE,  description: "Technical & Infrastructure" },
    ],
  },
  {
    id: "memory",
    label: "Memory",
    type: "root",
    description: "4-layer memory system",
    children: [
      { id: "mem-session", label: "Session", type: "memory", description: "Turn-by-turn context" },
      { id: "mem-project", label: "Project",  type: "memory", description: "Project-scoped decisions" },
      { id: "mem-global",  label: "Global",   type: "memory", description: "Reusable preferences" },
      { id: "mem-agent",   label: "Agent",    type: "memory", description: "Per-specialist knowledge" },
    ],
  },
  {
    id: "models",
    label: "Models",
    type: "root",
    description: "Ollama model management",
    children: [
      { id: "mod-installed",  label: "Installed",  type: "sub", description: "Active local models" },
      { id: "mod-available",  label: "Available",  type: "sub", description: "Catalog & pull queue" },
      { id: "mod-assignment", label: "Assignment", type: "sub", description: "Per-agent model binding" },
    ],
  },
  {
    id: "projects",
    label: "Projects",
    type: "root",
    description: "Workspaces, tasks, artifacts",
    children: [
      { id: "proj-workspaces", label: "Workspaces", type: "sub", description: "Named project spaces" },
      { id: "proj-tasks",      label: "Tasks",      type: "sub", description: "Task tracking" },
      { id: "proj-artifacts",  label: "Artifacts",  type: "sub", description: "Generated outputs" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    type: "root",
    description: "System configuration",
    children: [
      { id: "set-general",       label: "General",       type: "settings", description: "Theme, boot, clock" },
      { id: "set-persona",       label: "Persona",       type: "settings", description: "Personality profile" },
      { id: "set-models",        label: "Models",        type: "settings", description: "Model management" },
      { id: "set-river",         label: "RIVER",         type: "settings", description: "Routing & agents" },
      { id: "set-storage",       label: "Storage",       type: "settings", description: "Portable path inspection" },
      { id: "set-conversations", label: "Conversations", type: "settings", description: "Session management" },
      { id: "set-advanced",      label: "Advanced",      type: "settings", description: "Network & audit" },
    ],
  },
  {
    id: "coding",
    label: "Coding",
    type: "root",
    description: "Coding workspace",
    children: [
      { id: "code-assistant",  label: "Assistant",  type: "sub", description: "Coding prompts & review" },
      { id: "code-tasks",      label: "Tasks",      type: "sub", description: "Live project tasks" },
      { id: "code-scratchpad", label: "Scratchpad", type: "sub", description: "Local draft space" },
    ],
  },
  {
    id: "notepad",
    label: "Notepad",
    type: "root",
    description: "Encrypted private scratchpad",
    children: [
      { id: "note-locked",   label: "Locked",   type: "sub", description: "PIN-gated access" },
      { id: "note-entries",  label: "Entries",  type: "sub", description: "Encrypted notes" },
      { id: "note-settings", label: "Security", type: "sub", description: "PIN & attempt config" },
    ],
  },
];

const ROOT_ANGLES = [0, 51.4, 102.8, 154.2, 205.7, 257.1, 308.5];
const ROOT_RADIUS = 230;
const CHILD_RADIUS = 120;

function polarToXY(angleDeg: number, r: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: Math.cos(rad) * r, y: Math.sin(rad) * r };
}

function getNodeColor(node: NodeData, airlock: boolean, accent: string): string {
  if (node.type === "agent" && node.color) return node.color;
  return accent;
}

export function WaterUI() {
  const [networkState, setNetworkState] = useState<NetworkState>("OFF");
  const [driveMode, setDriveMode] = useState<DriveMode>("Deep");
  const [selectedRoot, setSelectedRoot] = useState<string | null>(null);
  const [selectedChild, setSelectedChild] = useState<string | null>(null);
  const [graphPath, setGraphPath] = useState<string[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "ai"; text: string }[]>([]);
  const [routingState, setRoutingState] = useState<"idle" | "routing" | "responding">("idle");
  const [routingTo, setRoutingTo] = useState<AgentId | null>(null);
  const [depth, setDepth] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  const airlock = networkState === "READ_ONLY";
  const accent = airlock ? RED_ACCENT : YELLOW;

  const killSwitch = useCallback(() => {
    setNetworkState("OFF");
  }, []);

  const toggleNetwork = useCallback(() => {
    setNetworkState((s) => (s === "OFF" ? "READ_ONLY" : "OFF"));
  }, []);

  const drillInto = useCallback((nodeId: string) => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setTimeout(() => {
      if (depth === 0) {
        setSelectedRoot(nodeId);
        setSelectedChild(null);
        setGraphPath([nodeId]);
        setDepth(1);
      } else if (depth === 1) {
        setSelectedChild(nodeId);
        setGraphPath((p) => [...p, nodeId]);
        setDepth(2);
      }
      setIsTransitioning(false);
    }, 320);
  }, [depth, isTransitioning]);

  const drillOut = useCallback(() => {
    if (isTransitioning || depth === 0) return;
    setIsTransitioning(true);
    setTimeout(() => {
      if (depth === 2) {
        setSelectedChild(null);
        setGraphPath((p) => p.slice(0, -1));
        setDepth(1);
      } else {
        setSelectedRoot(null);
        setSelectedChild(null);
        setGraphPath([]);
        setDepth(0);
      }
      setIsTransitioning(false);
    }, 320);
  }, [depth, isTransitioning]);

  const sendMessage = useCallback(() => {
    if (!chatInput.trim()) return;
    const msg = chatInput.trim();
    setChatInput("");
    setChatMessages((m) => [...m, { role: "user", text: msg }]);
    setRoutingState("routing");

    const agents: AgentId[] = ["OCEAN", "SEA", "RAIN", "LAKE", "RIVER"];
    const pick = agents[Math.floor(Math.random() * 4)];
    setRoutingTo(pick);

    setTimeout(() => {
      setRoutingState("responding");
      setTimeout(() => {
        const responses: Record<string, string> = {
          OCEAN: "Crafting a narrative arc that resonates with your audience...",
          SEA: "Mapping the distribution channels and audience vectors...",
          RAIN: "Structuring the revenue model for maximum conversion...",
          LAKE: "Architecting a clean, scalable solution...",
          RIVER: "Synthesizing cross-domain intelligence into a unified strategy...",
        };
        setChatMessages((m) => [...m, { role: "ai", text: `[${pick}] ${responses[pick]}` }]);
        setRoutingState("idle");
        setRoutingTo(null);
      }, 1200);
    }, 800);
  }, [chatInput]);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const activeRoot = selectedRoot ? ROOT_NODES.find((n) => n.id === selectedRoot) : null;

  const svgSize = 700;
  const cx = svgSize / 2;
  const cy = svgSize / 2;

  return (
    <div className={`water-root${airlock ? " airlock" : ""}`}>
      {airlock && <div className="airlock-banner"><span className="pulse-dot" style={{ background: accent }} />NETWORK ACTIVE — AIRLOCK MODE<span className="pulse-dot" style={{ background: accent }} /></div>}

      <header className="water-header">
        <div className="header-left">
          <span className="logo" style={{ color: accent }}>W</span>
          <span className="logo-text">WATER</span>
          <span className="version">v0.9.1</span>
        </div>

        <div className="header-center">
          {(["Focus", "Deep", "Fast", "Stealth"] as DriveMode[]).map((m) => (
            <button
              key={m}
              className={`mode-btn${driveMode === m ? " active" : ""}`}
              style={driveMode === m ? { color: accent, borderColor: accent } : {}}
              onClick={() => setDriveMode(m)}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="header-right">
          <button
            className={`network-pill${airlock ? " network-active" : ""}`}
            style={{ borderColor: accent, color: accent }}
            onClick={toggleNetwork}
          >
            <span className={`net-dot${airlock ? " blinking" : ""}`} style={{ background: accent }} />
            {airlock ? "NETWORK ON" : "NETWORK OFF"}
          </button>
          {airlock && (
            <button className="kill-btn" onClick={killSwitch} style={{ borderColor: RED_ACCENT, color: RED_ACCENT }}>
              ✕ KILL
            </button>
          )}
          <button className="chat-toggle" style={{ borderColor: accent, color: accent }} onClick={() => setShowChat((s) => !s)}>
            {showChat ? "HIDE CHAT" : "CHAT"}
          </button>
        </div>
      </header>

      <div className="water-body">
        <div className="graph-area">
          {depth > 0 && (
            <button className="back-btn" onClick={drillOut} style={{ color: accent, borderColor: accent }}>
              ← {graphPath.length > 1 ? graphPath[graphPath.length - 2] : "SURFACE"}
            </button>
          )}

          {depth > 0 && (
            <div className="breadcrumb">
              {graphPath.map((p, i) => (
                <span key={p}>
                  {i > 0 && <span style={{ color: "rgba(255,255,255,0.3)", margin: "0 6px" }}>/</span>}
                  <span style={{ color: accent }}>{p.toUpperCase()}</span>
                </span>
              ))}
            </div>
          )}

          <div
            className="graph-container"
            style={{
              transform: isTransitioning
                ? depth === 0
                  ? "scale(0.85) translateZ(-80px)"
                  : "scale(1.05) translateZ(30px)"
                : "scale(1) translateZ(0px)",
              opacity: isTransitioning ? 0.6 : 1,
            }}
          >
            <svg
              width={svgSize}
              height={svgSize}
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              className="graph-svg"
            >
              <defs>
                <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={accent} stopOpacity="0.25" />
                  <stop offset="100%" stopColor={accent} stopOpacity="0" />
                </radialGradient>
                <filter id="glow">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="strongGlow">
                  <feGaussianBlur stdDeviation="6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {depth === 0 && ROOT_NODES.map((node, i) => {
                const pos = polarToXY(ROOT_ANGLES[i], ROOT_RADIUS);
                const nx = cx + pos.x;
                const ny = cy + pos.y;
                return (
                  <line
                    key={`edge-${node.id}`}
                    x1={cx} y1={cy} x2={nx} y2={ny}
                    stroke={accent}
                    strokeWidth="1"
                    strokeOpacity="0.2"
                    strokeDasharray="4 6"
                  />
                );
              })}

              {depth === 1 && activeRoot?.children?.map((child, i) => {
                const angle = (360 / (activeRoot.children?.length || 1)) * i;
                const pos = polarToXY(angle, CHILD_RADIUS);
                const nx = cx + pos.x;
                const ny = cy + pos.y;
                const c = getNodeColor(child, airlock, accent);
                return (
                  <line
                    key={`child-edge-${child.id}`}
                    x1={cx} y1={cy} x2={nx} y2={ny}
                    stroke={c}
                    strokeWidth="1"
                    strokeOpacity="0.3"
                    strokeDasharray="4 6"
                  />
                );
              })}

              {routingState !== "idle" && routingTo && depth === 0 && (() => {
                const agentNode = ROOT_NODES[0].children?.find((c) => c.id === routingTo);
                if (!agentNode) return null;
                const idx = ROOT_NODES[0].children?.indexOf(agentNode) || 0;
                const pRoot = polarToXY(ROOT_ANGLES[0], ROOT_RADIUS);
                const pChild = polarToXY((360 / 5) * idx, CHILD_RADIUS);
                return (
                  <>
                    <circle cx={cx} cy={cy} r="6" fill={accent} filter="url(#glow)" className="routing-pulse" />
                    <line x1={cx} y1={cy} x2={cx + pRoot.x} y2={cy + pRoot.y}
                      stroke={accent} strokeWidth="2" strokeOpacity="0.8" className="routing-line" />
                  </>
                );
              })()}

              <circle cx={cx} cy={cy} r="80" fill="url(#coreGlow)" />
              <circle
                cx={cx} cy={cy} r="48"
                fill="#0a0a0a"
                stroke={accent}
                strokeWidth="2"
                filter="url(#strongGlow)"
                className="core-node-circle"
                style={{ cursor: depth > 0 ? "pointer" : "default" }}
                onClick={depth > 0 ? drillOut : undefined}
              />
              <text x={cx} y={cy - 4} textAnchor="middle" fill={accent} fontSize="13" fontWeight="700" fontFamily="monospace" letterSpacing="2">
                {depth === 0 ? "CORE" : depth === 1 ? activeRoot?.label?.toUpperCase() : selectedChild?.toUpperCase()}
              </text>
              <text x={cx} y={cy + 12} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="8" fontFamily="monospace">
                {routingState === "routing" ? "ROUTING..." : routingState === "responding" ? "RESPONDING" : driveMode.toUpperCase()}
              </text>

              {depth === 0 && ROOT_NODES.map((node, i) => {
                const pos = polarToXY(ROOT_ANGLES[i], ROOT_RADIUS);
                const nx = cx + pos.x;
                const ny = cy + pos.y;
                return (
                  <g key={node.id} style={{ cursor: "pointer" }} onClick={() => drillInto(node.id)}>
                    <circle
                      cx={nx} cy={ny} r="34"
                      fill="#0a0a0a"
                      stroke={accent}
                      strokeWidth="1.5"
                      strokeOpacity="0.7"
                      filter="url(#glow)"
                    />
                    <text x={nx} y={ny - 2} textAnchor="middle" fill="white" fontSize="10" fontWeight="600" fontFamily="monospace">
                      {node.label}
                    </text>
                    <text x={nx} y={ny + 12} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="7.5" fontFamily="monospace">
                      {node.children?.length || 0} nodes
                    </text>
                  </g>
                );
              })}

              {depth === 1 && activeRoot?.children?.map((child, i) => {
                const angle = (360 / (activeRoot.children?.length || 1)) * i;
                const pos = polarToXY(angle, CHILD_RADIUS);
                const nx = cx + pos.x;
                const ny = cy + pos.y;
                const c = getNodeColor(child, airlock, accent);
                const isActive = routingTo === child.id;
                return (
                  <g key={child.id} style={{ cursor: "pointer" }} onClick={() => drillInto(child.id)}>
                    <circle
                      cx={nx} cy={ny} r="30"
                      fill="#0a0a0a"
                      stroke={c}
                      strokeWidth={isActive ? 2.5 : 1.5}
                      strokeOpacity={isActive ? 1 : 0.7}
                      filter={isActive ? "url(#strongGlow)" : "url(#glow)"}
                    />
                    {isActive && <circle cx={nx} cy={ny} r="34" fill="none" stroke={c} strokeWidth="1" strokeOpacity="0.4" className="routing-ring" />}
                    <text x={nx} y={ny - 2} textAnchor="middle" fill={c} fontSize="9" fontWeight="700" fontFamily="monospace">
                      {child.label}
                    </text>
                    <text x={nx} y={ny + 10} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="7" fontFamily="monospace">
                      {child.description?.split(" ").slice(0, 2).join(" ")}
                    </text>
                  </g>
                );
              })}

              {depth === 2 && selectedChild && (() => {
                const cData = activeRoot?.children?.find((c) => c.id === selectedChild);
                return cData ? (
                  <g>
                    <text x={cx} y={cy + 70} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="11" fontFamily="monospace">
                      {cData.description}
                    </text>
                    <text x={cx} y={cy + 90} textAnchor="middle" fill={accent} fontSize="9" fontFamily="monospace">
                      ← CLICK CORE TO GO BACK
                    </text>
                  </g>
                ) : null;
              })()}
            </svg>
          </div>

          <div className="depth-indicator">
            {[0, 1, 2].map((d) => (
              <span key={d} className="depth-pip" style={{ background: d <= depth ? accent : "rgba(255,255,255,0.15)" }} />
            ))}
          </div>

          <div className="status-bar">
            <span style={{ color: "rgba(255,255,255,0.4)", fontSize: "11px", fontFamily: "monospace" }}>
              DEPTH {depth} / 2 &nbsp;·&nbsp; {graphPath.length > 0 ? graphPath.join(" › ") : "SURFACE"} &nbsp;·&nbsp;
              <span style={{ color: accent }}>{networkState}</span>
              {routingTo && <span> &nbsp;·&nbsp; ROUTING → <span style={{ color: AGENT_COLORS[routingTo] }}>{routingTo}</span></span>}
            </span>
          </div>
        </div>

        {showChat && (
          <div className="chat-panel">
            <div className="chat-header">
              <span style={{ color: accent, fontFamily: "monospace", fontSize: "12px", fontWeight: 700 }}>CONTROL ROOM</span>
              <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "10px", fontFamily: "monospace" }}>
                {routingState === "routing" ? "ROUTING..." : routingState === "responding" ? `→ ${routingTo}` : "IDLE"}
              </span>
            </div>
            <div className="chat-messages" ref={chatRef}>
              {chatMessages.length === 0 && (
                <div className="chat-empty">
                  <span style={{ color: "rgba(255,255,255,0.2)", fontSize: "12px", fontFamily: "monospace" }}>Send a message. RIVER routes it.</span>
                </div>
              )}
              {chatMessages.map((msg, i) => (
                <div key={i} className={`chat-msg ${msg.role}`} style={{ borderColor: msg.role === "ai" ? accent : "transparent" }}>
                  <span className="msg-role" style={{ color: msg.role === "ai" ? accent : "rgba(255,255,255,0.4)" }}>
                    {msg.role === "ai" ? "AI" : "YOU"}
                  </span>
                  <span className="msg-text">{msg.text}</span>
                </div>
              ))}
              {routingState !== "idle" && (
                <div className="chat-msg ai" style={{ borderColor: accent }}>
                  <span className="msg-role" style={{ color: accent }}>SYS</span>
                  <span className="msg-text typing-dots">
                    {routingState === "routing" ? `RIVER analyzing intent` : `${routingTo} responding`}
                    <span className="dot" /><span className="dot" /><span className="dot" />
                  </span>
                </div>
              )}
            </div>
            <div className="chat-input-row">
              <input
                className="chat-input"
                style={{ borderColor: `${accent}44`, outlineColor: accent }}
                placeholder="Send to RIVER..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              />
              <button className="send-btn" style={{ background: accent, color: "#000" }} onClick={sendMessage}>→</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
