import { useState, useCallback, useRef, useEffect } from "react";

type AgentId = "RIVER" | "OCEAN" | "SEA" | "RAIN" | "LAKE";
type NetworkState = "OFF" | "READ_ONLY";
type DriveMode = "Focus" | "Deep" | "Fast" | "Stealth";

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

function getNodeColor(node: NodeData, accent: string): string {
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

  const killSwitch = useCallback(() => setNetworkState("OFF"), []);
  const toggleNetwork = useCallback(() => setNetworkState((s) => (s === "OFF" ? "READ_ONLY" : "OFF")), []);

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
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chatMessages]);

  const activeRoot = selectedRoot ? ROOT_NODES.find((n) => n.id === selectedRoot) : null;
  const svgSize = 700;
  const cx = svgSize / 2;
  const cy = svgSize / 2;

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        background: airlock ? "#080000" : "#000",
        display: "flex",
        flexDirection: "column",
        fontFamily: "'JetBrains Mono', monospace",
        overflow: "hidden",
        color: "#fff",
        perspective: "900px",
        perspectiveOrigin: "center center",
        transition: "background 0.4s ease",
      }}
      data-testid="water-root"
    >
      {/* Airlock Banner */}
      {airlock && (
        <div style={{
          background: "rgba(255,30,30,0.08)",
          borderBottom: "1px solid rgba(255,30,30,0.3)",
          color: RED_ACCENT,
          textAlign: "center",
          fontSize: "11px",
          fontWeight: 700,
          letterSpacing: "3px",
          padding: "6px 12px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "16px",
          animation: "airlockPulse 2s ease-in-out infinite",
        }} data-testid="airlock-banner">
          <AirlockDot color={RED_ACCENT} />
          NETWORK ACTIVE — AIRLOCK MODE
          <AirlockDot color={RED_ACCENT} />
        </div>
      )}

      {/* Header */}
      <header style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 24px",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        background: "rgba(0,0,0,0.6)",
        backdropFilter: "blur(10px)",
        flexShrink: 0,
        zIndex: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "22px", fontWeight: 700, color: accent, transition: "color 0.3s ease" }}>W</span>
          <span style={{ fontSize: "14px", fontWeight: 600, color: "rgba(255,255,255,0.7)", letterSpacing: "3px" }}>WATER</span>
          <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.2)", letterSpacing: "1px" }}>v0.9.1</span>
        </div>

        <div style={{ display: "flex", gap: "6px" }}>
          {(["Focus", "Deep", "Fast", "Stealth"] as DriveMode[]).map((m) => (
            <button
              key={m}
              data-testid={`mode-btn-${m.toLowerCase()}`}
              onClick={() => setDriveMode(m)}
              style={{
                background: "transparent",
                border: `1px solid ${driveMode === m ? accent : "rgba(255,255,255,0.12)"}`,
                color: driveMode === m ? accent : "rgba(255,255,255,0.4)",
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: "10px",
                fontWeight: 600,
                letterSpacing: "1.5px",
                padding: "5px 12px",
                borderRadius: "3px",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              {m}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            data-testid="network-toggle"
            onClick={toggleNetwork}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "7px",
              background: airlock ? "rgba(255,30,30,0.08)" : "transparent",
              border: `1px solid ${accent}`,
              color: accent,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: "10px",
              fontWeight: 600,
              letterSpacing: "1.5px",
              padding: "5px 14px",
              borderRadius: "20px",
              cursor: "pointer",
              transition: "all 0.3s ease",
            }}
          >
            <span style={{
              width: "7px",
              height: "7px",
              borderRadius: "50%",
              background: accent,
              flexShrink: 0,
              animation: airlock ? "pulseDot 1s ease-in-out infinite" : "none",
            }} />
            {airlock ? "NETWORK ON" : "NETWORK OFF"}
          </button>

          {airlock && (
            <button
              data-testid="kill-switch"
              onClick={killSwitch}
              style={{
                background: "transparent",
                border: `1px solid ${RED_ACCENT}`,
                color: RED_ACCENT,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: "10px",
                fontWeight: 700,
                letterSpacing: "1.5px",
                padding: "5px 12px",
                borderRadius: "3px",
                cursor: "pointer",
              }}
            >
              ✕ KILL
            </button>
          )}

          <button
            data-testid="chat-toggle"
            onClick={() => setShowChat((s) => !s)}
            style={{
              background: "transparent",
              border: `1px solid ${accent}`,
              color: accent,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: "10px",
              fontWeight: 600,
              letterSpacing: "1.5px",
              padding: "5px 12px",
              borderRadius: "3px",
              cursor: "pointer",
            }}
          >
            {showChat ? "HIDE CHAT" : "CHAT"}
          </button>
        </div>
      </header>

      {/* Body */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Graph area */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", position: "relative" }}>
          {depth > 0 && (
            <button
              data-testid="back-btn"
              onClick={drillOut}
              style={{
                position: "absolute",
                top: "16px",
                left: "20px",
                background: "transparent",
                border: `1px solid ${accent}`,
                color: accent,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "1px",
                padding: "5px 12px",
                borderRadius: "3px",
                cursor: "pointer",
                zIndex: 5,
              }}
            >
              ← {graphPath.length > 1 ? graphPath[graphPath.length - 2].toUpperCase() : "SURFACE"}
            </button>
          )}

          {depth > 0 && (
            <div style={{
              position: "absolute",
              top: "16px",
              left: "50%",
              transform: "translateX(-50%)",
              fontSize: "10px",
              letterSpacing: "1px",
              color: "rgba(255,255,255,0.3)",
            }} data-testid="breadcrumb">
              {graphPath.map((p, i) => (
                <span key={p}>
                  {i > 0 && <span style={{ color: "rgba(255,255,255,0.3)", margin: "0 6px" }}>/</span>}
                  <span style={{ color: accent }}>{p.toUpperCase()}</span>
                </span>
              ))}
            </div>
          )}

          {/* 3D Graph container */}
          <div
            style={{
              transform: isTransitioning
                ? depth === 0
                  ? "scale(0.82) translateZ(-100px)"
                  : "scale(1.08) translateZ(40px)"
                : "scale(1) translateZ(0px)",
              opacity: isTransitioning ? 0.5 : 1,
              transition: "transform 0.35s cubic-bezier(0.25,0.46,0.45,0.94), opacity 0.35s ease",
              transformStyle: "preserve-3d",
              willChange: "transform, opacity",
            }}
            data-testid="graph-container"
          >
            <svg
              width={svgSize}
              height={svgSize}
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              style={{ overflow: "visible" }}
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

              {/* Edges — depth 0 */}
              {depth === 0 && ROOT_NODES.map((node, i) => {
                const pos = polarToXY(ROOT_ANGLES[i], ROOT_RADIUS);
                return (
                  <line
                    key={`edge-${node.id}`}
                    x1={cx} y1={cy}
                    x2={cx + pos.x} y2={cy + pos.y}
                    stroke={accent} strokeWidth="1" strokeOpacity="0.2" strokeDasharray="4 6"
                  />
                );
              })}

              {/* Edges — depth 1 */}
              {depth === 1 && activeRoot?.children?.map((child, i) => {
                const angle = (360 / (activeRoot.children?.length || 1)) * i;
                const pos = polarToXY(angle, CHILD_RADIUS);
                const c = getNodeColor(child, accent);
                return (
                  <line
                    key={`child-edge-${child.id}`}
                    x1={cx} y1={cy}
                    x2={cx + pos.x} y2={cy + pos.y}
                    stroke={c} strokeWidth="1" strokeOpacity="0.3" strokeDasharray="4 6"
                  />
                );
              })}

              {/* Routing animation */}
              {routingState !== "idle" && depth === 0 && (
                <>
                  <circle cx={cx} cy={cy} r="6" fill={accent} filter="url(#glow)">
                    <animate attributeName="r" values="6;10;6" dur="0.8s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="1;0.6;1" dur="0.8s" repeatCount="indefinite" />
                  </circle>
                  <line
                    x1={cx} y1={cy}
                    x2={cx + polarToXY(ROOT_ANGLES[0], ROOT_RADIUS).x}
                    y2={cy + polarToXY(ROOT_ANGLES[0], ROOT_RADIUS).y}
                    stroke={accent} strokeWidth="2" strokeOpacity="0.8" strokeDasharray="6 4"
                  >
                    <animate attributeName="stroke-dashoffset" from="0" to="-10" dur="0.5s" repeatCount="indefinite" />
                  </line>
                </>
              )}

              {/* Core node */}
              <circle cx={cx} cy={cy} r="80" fill="url(#coreGlow)" />
              <circle
                cx={cx} cy={cy} r="48"
                fill="#0a0a0a"
                stroke={accent}
                strokeWidth="2"
                filter="url(#strongGlow)"
                style={{ cursor: depth > 0 ? "pointer" : "default" }}
                onClick={depth > 0 ? drillOut : undefined}
                data-testid="core-node"
              />
              <text x={cx} y={cy - 4} textAnchor="middle" fill={accent} fontSize="13" fontWeight="700" fontFamily="monospace" letterSpacing="2">
                {depth === 0 ? "CORE" : depth === 1 ? activeRoot?.label?.toUpperCase() : selectedChild?.split("-").pop()?.toUpperCase()}
              </text>
              <text x={cx} y={cy + 12} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="8" fontFamily="monospace">
                {routingState === "routing" ? "ROUTING..." : routingState === "responding" ? "RESPONDING" : driveMode.toUpperCase()}
              </text>

              {/* Root nodes — depth 0 */}
              {depth === 0 && ROOT_NODES.map((node, i) => {
                const pos = polarToXY(ROOT_ANGLES[i], ROOT_RADIUS);
                const nx = cx + pos.x;
                const ny = cy + pos.y;
                return (
                  <g key={node.id} style={{ cursor: "pointer" }} onClick={() => drillInto(node.id)} data-testid={`node-${node.id}`}>
                    <circle cx={nx} cy={ny} r="34" fill="#0a0a0a" stroke={accent} strokeWidth="1.5" strokeOpacity="0.7" filter="url(#glow)" />
                    <text x={nx} y={ny - 2} textAnchor="middle" fill="white" fontSize="10" fontWeight="600" fontFamily="monospace">
                      {node.label}
                    </text>
                    <text x={nx} y={ny + 12} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="7.5" fontFamily="monospace">
                      {node.children?.length || 0} nodes
                    </text>
                  </g>
                );
              })}

              {/* Child nodes — depth 1 */}
              {depth === 1 && activeRoot?.children?.map((child, i) => {
                const angle = (360 / (activeRoot.children?.length || 1)) * i;
                const pos = polarToXY(angle, CHILD_RADIUS);
                const nx = cx + pos.x;
                const ny = cy + pos.y;
                const c = getNodeColor(child, accent);
                const isActive = routingTo === child.id;
                return (
                  <g key={child.id} style={{ cursor: "pointer" }} onClick={() => drillInto(child.id)} data-testid={`child-node-${child.id}`}>
                    <circle cx={nx} cy={ny} r="30" fill="#0a0a0a" stroke={c} strokeWidth={isActive ? 2.5 : 1.5} strokeOpacity={isActive ? 1 : 0.7} filter={isActive ? "url(#strongGlow)" : "url(#glow)"} />
                    {isActive && (
                      <circle cx={nx} cy={ny} r="34" fill="none" stroke={c} strokeWidth="1" strokeOpacity="0.4">
                        <animate attributeName="r" values="30;44" dur="1.2s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.6;0" dur="1.2s" repeatCount="indefinite" />
                      </circle>
                    )}
                    <text x={nx} y={ny - 2} textAnchor="middle" fill={c} fontSize="9" fontWeight="700" fontFamily="monospace">
                      {child.label}
                    </text>
                    <text x={nx} y={ny + 10} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="7" fontFamily="monospace">
                      {child.description?.split(" ").slice(0, 2).join(" ")}
                    </text>
                  </g>
                );
              })}

              {/* Deep level content */}
              {depth === 2 && selectedChild && (() => {
                const cData = activeRoot?.children?.find((c) => c.id === selectedChild);
                return cData ? (
                  <g>
                    <text x={cx} y={cy + 70} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="11" fontFamily="monospace">
                      {cData.description}
                    </text>
                    <text x={cx} y={cy + 90} textAnchor="middle" fill={accent} fontSize="9" fontFamily="monospace">
                      CLICK CORE TO GO BACK
                    </text>
                  </g>
                ) : null;
              })()}
            </svg>
          </div>

          {/* Depth pips */}
          <div style={{ display: "flex", gap: "8px", marginTop: "16px" }} data-testid="depth-indicator">
            {[0, 1, 2].map((d) => (
              <span key={d} style={{
                width: "32px",
                height: "3px",
                borderRadius: "2px",
                background: d <= depth ? accent : "rgba(255,255,255,0.15)",
                transition: "background 0.3s ease",
              }} />
            ))}
          </div>

          {/* Status bar */}
          <div style={{
            marginTop: "12px",
            padding: "6px 16px",
            border: "1px solid rgba(255,255,255,0.05)",
            borderRadius: "4px",
            background: "rgba(255,255,255,0.02)",
          }} data-testid="status-bar">
            <span style={{ color: "rgba(255,255,255,0.4)", fontSize: "11px", fontFamily: "monospace" }}>
              DEPTH {depth} / 2 &nbsp;·&nbsp; {graphPath.length > 0 ? graphPath.join(" › ") : "SURFACE"} &nbsp;·&nbsp;
              <span style={{ color: accent }}>{networkState}</span>
              {routingTo && (
                <span> &nbsp;·&nbsp; ROUTING → <span style={{ color: AGENT_COLORS[routingTo] }}>{routingTo}</span></span>
              )}
            </span>
          </div>
        </div>

        {/* Chat panel */}
        {showChat && (
          <div style={{
            width: "340px",
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            borderLeft: "1px solid rgba(255,255,255,0.06)",
            background: "rgba(5,5,5,0.8)",
          }} data-testid="chat-panel">
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "12px 16px",
              borderBottom: "1px solid rgba(255,255,255,0.06)",
            }}>
              <span style={{ color: accent, fontFamily: "monospace", fontSize: "12px", fontWeight: 700 }}>CONTROL ROOM</span>
              <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "10px", fontFamily: "monospace" }}>
                {routingState === "routing" ? "ROUTING..." : routingState === "responding" ? `→ ${routingTo}` : "IDLE"}
              </span>
            </div>

            <div ref={chatRef} style={{
              flex: 1,
              overflowY: "auto",
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              scrollbarWidth: "thin",
              scrollbarColor: "rgba(255,255,255,0.1) transparent",
            }} data-testid="chat-messages">
              {chatMessages.length === 0 && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
                  <span style={{ color: "rgba(255,255,255,0.2)", fontSize: "12px", fontFamily: "monospace" }}>Send a message. RIVER routes it.</span>
                </div>
              )}
              {chatMessages.map((msg, i) => (
                <div key={i} style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  padding: "10px 12px",
                  borderRadius: "4px",
                  borderLeft: `2px solid ${msg.role === "ai" ? accent : "transparent"}`,
                  background: "rgba(255,255,255,0.02)",
                }} data-testid={`chat-msg-${i}`}>
                  <span style={{ fontSize: "9px", fontWeight: 700, letterSpacing: "2px", color: msg.role === "ai" ? accent : "rgba(255,255,255,0.4)" }}>
                    {msg.role === "ai" ? "AI" : "YOU"}
                  </span>
                  <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.7)", lineHeight: 1.5 }}>{msg.text}</span>
                </div>
              ))}
              {routingState !== "idle" && (
                <div style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  padding: "10px 12px",
                  borderRadius: "4px",
                  borderLeft: `2px solid ${accent}`,
                  background: "rgba(255,255,255,0.02)",
                }}>
                  <span style={{ fontSize: "9px", fontWeight: 700, letterSpacing: "2px", color: accent }}>SYS</span>
                  <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.7)", display: "flex", alignItems: "center", gap: "4px" }}>
                    {routingState === "routing" ? "RIVER analyzing intent" : `${routingTo} responding`}
                    <TypingDots />
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "8px", padding: "12px", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
              <input
                data-testid="chat-input"
                style={{
                  flex: 1,
                  background: "rgba(255,255,255,0.04)",
                  border: `1px solid ${accent}44`,
                  borderRadius: "4px",
                  color: "#fff",
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: "11px",
                  padding: "8px 10px",
                  outline: "none",
                }}
                placeholder="Send to RIVER..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              />
              <button
                data-testid="send-btn"
                onClick={sendMessage}
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "4px",
                  border: "none",
                  background: accent,
                  color: "#000",
                  fontSize: "16px",
                  fontWeight: 700,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >→</button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes airlockPulse {
          0%, 100% { background: rgba(255,30,30,0.08); }
          50% { background: rgba(255,30,30,0.14); }
        }
        @keyframes pulseDot {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(0.7); }
        }
        @keyframes dotBounce {
          0%, 100% { transform: translateY(0); opacity: 0.4; }
          50% { transform: translateY(-4px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

function AirlockDot({ color }: { color: string }) {
  return (
    <span style={{
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: color,
      display: "inline-block",
      animation: "pulseDot 1.2s ease-in-out infinite",
    }} />
  );
}

function TypingDots() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{
          width: "5px",
          height: "5px",
          borderRadius: "50%",
          background: "rgba(255,255,255,0.4)",
          display: "inline-block",
          animation: `dotBounce 1s ease-in-out infinite`,
          animationDelay: `${i * 0.15}s`,
        }} />
      ))}
    </>
  );
}
