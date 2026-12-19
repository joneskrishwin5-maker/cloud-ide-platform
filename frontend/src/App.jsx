import { useCallback, useEffect, useState } from "react";
import EditorPane from "./editor/EditorPane";
import TerminalPane from "./terminal/TerminalPane";
import socket from "./shared/socket";
import {
  addRoomFile,
  createRoom,
  getRoom,
  saveRoomFiles,
} from "./services/roomApi";

const INITIAL_FILES = [
  {
    name: "main.py",
    language: "python",
    content: `# Cloud IDE - Python\ndef greet(name: str) -> str:\n    return f"Hello, {name}! Welcome to Cloud IDE."\n\nif __name__ == "__main__":\n    print(greet("Developer"))\n`,
  },
  {
    name: "index.js",
    language: "javascript",
    content: `// Cloud IDE - JavaScript\nfunction greet(name) {\n  return \`Hello, \${name}! Ready to code on Cloud IDE.\`;\n}\n\nconsole.log(greet("Developer"));\n`,
  },
  {
    name: "app.cpp",
    language: "cpp",
    content: `// Cloud IDE - C++\n#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello from Cloud IDE C++!" << endl;\n    return 0;\n}\n`,
  },
];

const RECENT_ROOMS_KEY = "cloud_ide_recent_rooms_v1";
const MAX_RECENT_ROOMS = 8;

function getInitialRoomId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("room")?.trim() || "demo-room";
}

function loadRecentRooms() {
  try {
    const raw = localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return ["demo-room"];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return ["demo-room"];
    return parsed.filter((id) => typeof id === "string" && id.trim()).slice(0, MAX_RECENT_ROOMS);
  } catch {
    return ["demo-room"];
  }
}

function detectLanguage(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".cpp") || lower.endsWith(".cc") || lower.endsWith(".h"))
    return "cpp";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".html")) return "html";
  return "javascript";
}

function normalizeRoomFiles(roomPayload) {
  const rawFiles =
    roomPayload?.room?.files ||
    roomPayload?.files ||
    roomPayload?.data?.files;

  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    return null;
  }

  return rawFiles.map((f) => ({
    name: f.name || f.fileName,
    language: f.language || detectLanguage(f.name || f.fileName || "file.js"),
    content: f.content ?? "",
  }));
}

export default function App() {
  const [roomId, setRoomId] = useState(getInitialRoomId);
  const [roomInput, setRoomInput] = useState(getInitialRoomId);
  const [recentRooms, setRecentRooms] = useState(loadRecentRooms);
  const [hoveredFileName, setHoveredFileName] = useState(null);

  const [onlineUsers, setOnlineUsers] = useState([]);
  const [runtimeMode, setRuntimeMode] = useState("docker");
  const [wasmRunRequest, setWasmRunRequest] = useState(null);

  const [files, setFiles] = useState(INITIAL_FILES);
  const [openTabNames, setOpenTabNames] = useState(["main.py", "index.js"]);
  const [activeFileName, setActiveFileName] = useState("main.py");
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");

  const [roomStatus, setRoomStatus] = useState("idle"); // idle | loading | synced | error
  const [saveStatus, setSaveStatus] = useState("Saved"); // Saved | Saving... | Unsaved | Error

  const recordRecentRoom = useCallback((targetId) => {
    const clean = (targetId || "").trim();
    if (!clean) return;
    setRecentRooms((prev) => {
      const next = [clean, ...prev.filter((r) => r !== clean)].slice(
        0,
        MAX_RECENT_ROOMS
      );
      try {
        localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Sync ?room= URL parameter and recent rooms whenever roomId changes
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("room", roomId);
    window.history.replaceState({}, "", url.toString());
    setRoomInput(roomId);
    recordRecentRoom(roomId);
  }, [roomId, recordRecentRoom]);

  // Load room data from backend API and join socket room
  const loadRoomAndJoin = useCallback(
    async (targetRoomId, { createIfMissing = false } = {}) => {
      setRoomStatus("loading");
      try {
        let roomData;
        try {
          roomData = await getRoom(targetRoomId);
        } catch (err) {
          if (createIfMissing) {
            roomData = await createRoom({
              roomId: targetRoomId,
              files: INITIAL_FILES,
            });
          } else {
            throw err;
          }
        }

        const loadedFiles = normalizeRoomFiles(roomData);
        if (loadedFiles) {
          setFiles(loadedFiles);
          const firstName = loadedFiles[0].name;
          setActiveFileName(firstName);
          setOpenTabNames(loadedFiles.slice(0, 2).map((f) => f.name));
        }

        setRoomStatus("synced");
        setSaveStatus("Saved");
      } catch {
        // Backend room endpoint not yet created or unreachable -> keep local state working
        setRoomStatus("idle");
      }

      if (socket.connected) {
        socket.emit("room:join", { roomId: targetRoomId, username: "Developer" });
      }
    },
    []
  );

  useEffect(() => {
    loadRoomAndJoin(roomId);
  }, [roomId, loadRoomAndJoin]);

  // Listen for collaborative updates, room users, and runtime mode
  useEffect(() => {
    const handleConnect = () => {
      socket.emit("room:join", { roomId, username: "Developer" });
    };

    const handleCodeUpdate = ({ fileName, content, senderId } = {}) => {
      if (!fileName || senderId === socket.id) return;
      setFiles((prev) =>
        prev.map((file) =>
          file.name === fileName ? { ...file, content } : file
        )
      );
    };

    const handleRoomUsers = (payload) => {
      const users = Array.isArray(payload) ? payload : payload?.users || [];
      setOnlineUsers(users);
    };

    const handleRuntimeMode = ({ mode } = {}) => {
      if (mode) setRuntimeMode(mode);
    };

    socket.on("connect", handleConnect);
    socket.on("code:update", handleCodeUpdate);
    socket.on("room:users", handleRoomUsers);
    socket.on("runtime:mode", handleRuntimeMode);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("code:update", handleCodeUpdate);
      socket.off("room:users", handleRoomUsers);
      socket.off("runtime:mode", handleRuntimeMode);
    };
  }, [roomId]);

  const handleJoinRoom = (e) => {
    e.preventDefault();
    const cleaned = roomInput.trim();
    if (!cleaned) return;
    recordRecentRoom(cleaned);
    if (cleaned === roomId) {
      loadRoomAndJoin(cleaned, { createIfMissing: true });
      return;
    }
    setRoomId(cleaned);
  };

  const handleSelectRecentRoom = (targetId) => {
    if (!targetId) return;
    recordRecentRoom(targetId);
    if (targetId === roomId) {
      loadRoomAndJoin(targetId);
      return;
    }
    setRoomId(targetId);
  };

  const handleDeleteRecentRoom = (e, targetId) => {
    e.stopPropagation();
    setRecentRooms((prev) => {
      const next = prev.filter((r) => r !== targetId);
      try {
        localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleClearRecentRooms = () => {
    const keepCurrent = roomId ? [roomId] : [];
    setRecentRooms(keepCurrent);
    try {
      localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(keepCurrent));
    } catch {
      // ignore storage errors
    }
  };

  const handleCreateNewRoom = async () => {
    const generatedId = `room-${Math.random().toString(36).slice(2, 7)}`;
    recordRecentRoom(generatedId);
    setRoomInput(generatedId);
    setRoomId(generatedId);
    try {
      await createRoom({ roomId: generatedId, files: INITIAL_FILES });
      setRoomStatus("synced");
    } catch {
      setRoomStatus("idle");
    }
  };

  const handleSaveFiles = async () => {
    setSaveStatus("Saving...");
    try {
      await saveRoomFiles(roomId, { files });
      setSaveStatus("Saved");
    } catch {
      setSaveStatus("Error");
    }
  };

  const handleOpenFile = (fileName) => {
    if (!openTabNames.includes(fileName)) {
      setOpenTabNames((prev) => [...prev, fileName]);
    }
    setActiveFileName(fileName);
  };

  const handleCloseTab = (fileName) => {
    const updated = openTabNames.filter((name) => name !== fileName);
    setOpenTabNames(updated);
    if (activeFileName === fileName) {
      setActiveFileName(updated[updated.length - 1] || null);
    }
  };

  const handleDeleteFile = (e, fileName) => {
    e.stopPropagation();
    const remainingFiles = files.filter((f) => f.name !== fileName);
    const remainingTabs = openTabNames.filter((name) => name !== fileName);

    setFiles(remainingFiles);
    setOpenTabNames(remainingTabs);
    setSaveStatus("Unsaved");

    if (activeFileName === fileName) {
      const fallback =
        remainingTabs[remainingTabs.length - 1] ||
        remainingFiles[0]?.name ||
        null;
      setActiveFileName(fallback);
    }
  };

  const handleCodeChange = (fileName, newContent) => {
    setSaveStatus("Unsaved");
    setFiles((prev) =>
      prev.map((file) =>
        file.name === fileName ? { ...file, content: newContent } : file
      )
    );

    if (socket.connected) {
      socket.emit("code:change", {
        roomId,
        fileName,
        content: newContent,
      });
    }
  };

  const handleRunCode = () => {
    const current = files.find((f) => f.name === activeFileName);
    if (!current) return;

    if (runtimeMode === "wasm") {
      setWasmRunRequest({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        filename: current.name,
        language: current.language,
        code: current.content,
      });
      return;
    }

    if (!socket.connected) return;

    socket.emit("code:run", {
      roomId,
      language: current.language,
      code: current.content,
      filename: current.name,
      mode: runtimeMode,
    });
  };

  const handleCreateFile = async (e) => {
    e.preventDefault();
    const trimmed = newFileName.trim();
    if (!trimmed) return;

    const newFileObj = {
      name: trimmed,
      language: detectLanguage(trimmed),
      content: "",
    };

    const exists = files.some((f) => f.name === trimmed);
    if (!exists) {
      setFiles((prev) => [...prev, newFileObj]);
      addRoomFile(roomId, newFileObj).catch(() => {});
    }

    setOpenTabNames((prev) =>
      prev.includes(trimmed) ? prev : [...prev, trimmed]
    );
    setActiveFileName(trimmed);
    setNewFileName("");
    setIsCreatingFile(false);
  };

  const openFiles = openTabNames
    .map((name) => files.find((f) => f.name === name))
    .filter(Boolean);

  const activeFile = files.find((f) => f.name === activeFileName) || null;

  const saveBadgeStyle =
    saveStatus === "Saved"
      ? { bg: "#152920", color: "#4ade80", border: "#234736" }
      : saveStatus === "Unsaved"
      ? { bg: "#2d2312", color: "#fbbf24", border: "#4d3b1b" }
      : saveStatus === "Error"
      ? { bg: "#2e1619", color: "#f87171", border: "#522329" }
      : { bg: "#192338", color: "#60a5fa", border: "#273b61" };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: "#0f1116",
        color: "#e5e9f0",
        fontFamily:
          'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        overflow: "hidden",
      }}
    >
      {/* Top Toolbar */}
      <header
        style={{
          minHeight: "48px",
          flexShrink: 0,
          backgroundColor: "#161a22",
          borderBottom: "1px solid #252b38",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 14px",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                width: "9px",
                height: "9px",
                borderRadius: "50%",
                backgroundColor: "#3b82f6",
                boxShadow: "0 0 8px rgba(59, 130, 246, 0.7)",
              }}
            />
            <span
              style={{
                fontWeight: 700,
                fontSize: "14px",
                letterSpacing: "-0.01em",
                color: "#f8fafc",
              }}
            >
              Cloud IDE Platform
            </span>
          </div>

          <form
            onSubmit={handleJoinRoom}
            style={{ display: "flex", alignItems: "center", gap: "6px" }}
          >
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="Room ID"
              style={{
                width: "136px",
                padding: "5px 9px",
                fontSize: "12px",
                fontFamily: "monospace",
                backgroundColor: "#0f1116",
                color: "#f8fafc",
                border: "1px solid #2d3546",
                borderRadius: "6px",
                outline: "none",
              }}
            />
            <button
              type="submit"
              style={{
                padding: "5px 11px",
                fontSize: "12px",
                fontWeight: 500,
                backgroundColor: "#212734",
                color: "#e5e9f0",
                border: "1px solid #323b4e",
                borderRadius: "6px",
                cursor: "pointer",
              }}
            >
              Join
            </button>
            <button
              type="button"
              onClick={handleCreateNewRoom}
              style={{
                padding: "5px 11px",
                fontSize: "12px",
                fontWeight: 600,
                backgroundColor: "#2563eb",
                color: "#ffffff",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
              }}
            >
              + New Room
            </button>
          </form>

          <button
            type="button"
            onClick={handleSaveFiles}
            style={{
              padding: "5px 10px",
              fontSize: "12px",
              fontWeight: 500,
              backgroundColor: saveBadgeStyle.bg,
              color: saveBadgeStyle.color,
              border: `1px solid ${saveBadgeStyle.border}`,
              borderRadius: "6px",
              cursor: "pointer",
            }}
          >
            Save ({saveStatus})
          </button>

          <span
            style={{
              fontSize: "11px",
              fontWeight: 500,
              padding: "3px 9px",
              borderRadius: "999px",
              backgroundColor: "#142720",
              color: "#4ade80",
              border: "1px solid #224437",
            }}
          >
            {onlineUsers.length || 1} online • {roomStatus}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            onClick={handleRunCode}
            disabled={!activeFile}
            style={{
              padding: "6px 14px",
              backgroundColor: activeFile ? "#16a34a" : "#222733",
              color: activeFile ? "#ffffff" : "#6b7280",
              border: "none",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: activeFile ? "pointer" : "not-allowed",
            }}
          >
            ▶ Run ({runtimeMode.toUpperCase()})
          </button>

          <button
            type="button"
            disabled
            title="Reserved for Week 3 time-travel replay"
            style={{
              padding: "6px 12px",
              backgroundColor: "#1c202a",
              color: "#6b7280",
              border: "1px solid #2b3242",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "not-allowed",
            }}
          >
            Replay
          </button>
        </div>
      </header>

      {/* Recent / Past Rooms Strip */}
      <div
        style={{
          minHeight: "34px",
          flexShrink: 0,
          backgroundColor: "#12161e",
          borderBottom: "1px solid #222836",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "4px 14px",
          gap: "8px",
          overflowX: "auto",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            overflowX: "auto",
          }}
        >
          <span
            style={{
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.05em",
              color: "#7e879b",
              textTransform: "uppercase",
              marginRight: "4px",
              whiteSpace: "nowrap",
            }}
          >
            Recent Rooms:
          </span>

          {recentRooms.length === 0 ? (
            <span style={{ fontSize: "11.5px", color: "#646d82" }}>
              No recent rooms
            </span>
          ) : (
            recentRooms.map((id) => {
              const isCurrent = id === roomId;
              return (
                <div
                  key={id}
                  onClick={() => handleSelectRecentRoom(id)}
                  title={`Switch to room ${id}`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "3px 8px",
                    borderRadius: "999px",
                    fontSize: "11.5px",
                    fontFamily: "monospace",
                    cursor: "pointer",
                    backgroundColor: isCurrent ? "#1d3557" : "#1a1f2b",
                    color: isCurrent ? "#93c5fd" : "#cbd5e1",
                    border: isCurrent
                      ? "1px solid #3b82f6"
                      : "1px solid #2a3142",
                    whiteSpace: "nowrap",
                  }}
                >
                  <span>{id}</span>
                  <button
                    type="button"
                    title={`Remove ${id} from recent rooms`}
                    onClick={(e) => handleDeleteRecentRoom(e, id)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "inherit",
                      cursor: "pointer",
                      fontSize: "12px",
                      lineHeight: 1,
                      padding: "0 2px",
                      opacity: 0.75,
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })
          )}
        </div>

        {recentRooms.length > 1 && (
          <button
            type="button"
            onClick={handleClearRecentRooms}
            title="Clear past rooms except current room"
            style={{
              background: "transparent",
              border: "1px solid #2a3142",
              borderRadius: "5px",
              color: "#94a3b8",
              fontSize: "11px",
              padding: "2px 8px",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Clear History
          </button>
        )}
      </div>

      {/* Main Split Workspace */}
      <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
        {/* Left File Tree */}
        <aside
          style={{
            width: "220px",
            flexShrink: 0,
            backgroundColor: "#141821",
            borderRight: "1px solid #252b38",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              padding: "10px 12px",
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#8b94a8",
              borderBottom: "1px solid #202634",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span>EXPLORER</span>
            <button
              type="button"
              onClick={() => setIsCreatingFile((prev) => !prev)}
              style={{
                background: "#1e2433",
                color: "#f1f5f9",
                border: "1px solid #323b4e",
                borderRadius: "5px",
                padding: "2px 8px",
                fontSize: "11px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              + New
            </button>
          </div>

          {isCreatingFile && (
            <form
              onSubmit={handleCreateFile}
              style={{
                display: "flex",
                gap: "5px",
                padding: "8px 10px",
                borderBottom: "1px solid #202634",
                backgroundColor: "#181d28",
              }}
            >
              <input
                type="text"
                placeholder="file.py or app.js"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                autoFocus
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "4px 7px",
                  fontSize: "12px",
                  backgroundColor: "#0f1116",
                  color: "#fff",
                  border: "1px solid #3b82f6",
                  borderRadius: "5px",
                  outline: "none",
                }}
              />
              <button
                type="submit"
                style={{
                  padding: "4px 9px",
                  fontSize: "11px",
                  fontWeight: 600,
                  backgroundColor: "#2563eb",
                  color: "#fff",
                  border: "none",
                  borderRadius: "5px",
                  cursor: "pointer",
                }}
              >
                Add
              </button>
            </form>
          )}

          <div style={{ padding: "6px 0", overflowY: "auto", flex: 1 }}>
            {files.length === 0 ? (
              <div
                style={{
                  padding: "16px 14px",
                  fontSize: "12px",
                  color: "#6b7387",
                }}
              >
                No files in room. Click <strong>+ New</strong> to add one.
              </div>
            ) : (
              files.map((file) => {
                const isSelected = file.name === activeFileName;
                const isHovered = hoveredFileName === file.name;
                return (
                  <div
                    key={file.name}
                    onClick={() => handleOpenFile(file.name)}
                    onMouseEnter={() => setHoveredFileName(file.name)}
                    onMouseLeave={() => setHoveredFileName(null)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "7px 10px 7px 12px",
                      cursor: "pointer",
                      fontSize: "12.5px",
                      fontFamily: "monospace",
                      backgroundColor: isSelected
                        ? "#1f2738"
                        : isHovered
                        ? "#191e2b"
                        : "transparent",
                      color: isSelected ? "#ffffff" : "#cbd5e1",
                      borderLeft: isSelected
                        ? "2px solid #3b82f6"
                        : "2px solid transparent",
                    }}
                  >
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {file.name}
                    </span>

                    <button
                      type="button"
                      title={`Delete ${file.name}`}
                      onClick={(e) => handleDeleteFile(e, file.name)}
                      style={{
                        opacity: isHovered || isSelected ? 0.85 : 0.35,
                        background: "transparent",
                        border: "none",
                        color: "#f87171",
                        cursor: "pointer",
                        fontSize: "13px",
                        lineHeight: 1,
                        padding: "1px 4px",
                        borderRadius: "4px",
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Side: Editor Pane + Live Terminal Pane */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <div style={{ flex: 7, minHeight: 0, overflow: "hidden" }}>
            <EditorPane
              openFiles={openFiles}
              activeFile={activeFile}
              onSelectTab={setActiveFileName}
              onCloseTab={handleCloseTab}
              onCodeChange={handleCodeChange}
            />
          </div>

          <div
            style={{
              flex: 3,
              minHeight: "180px",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              borderTop: "1px solid #252b38",
            }}
          >
            <TerminalPane
              roomId={roomId}
              username="Developer"
              wasmRunRequest={wasmRunRequest}
              onRuntimeModeChange={setRuntimeMode}
            />
          </div>
        </div>
      </div>
    </div>
  );
}