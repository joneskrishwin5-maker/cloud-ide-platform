import { useCallback, useEffect, useState } from "react";
import EditorPane from "./editor/EditorPane";
import TerminalPane from "./terminal/TerminalPane";
import ReplayDrawer from "./components/ReplayDrawer";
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
    return parsed
      .filter((id) => typeof id === "string" && id.trim())
      .slice(0, MAX_RECENT_ROOMS);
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
  const [socketConnected, setSocketConnected] = useState(socket.connected);
  const [runtimeMode, setRuntimeMode] = useState("docker");
  const [wasmRunRequest, setWasmRunRequest] = useState(null);
  const [dockerRunRequest, setDockerRunRequest] = useState(null);
  const [stopRequest, setStopRequest] = useState(null);
  const [execState, setExecState] = useState({
    isRunning: false,
    isStopping: false,
  });

  const [files, setFiles] = useState(INITIAL_FILES);
  const [openTabNames, setOpenTabNames] = useState(["main.py", "index.js"]);
  const [activeFileName, setActiveFileName] = useState("main.py");
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");

  const [isReplayOpen, setIsReplayOpen] = useState(false);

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

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("room", roomId);
    window.history.replaceState({}, "", url.toString());
    setRoomInput(roomId);
    recordRecentRoom(roomId);
  }, [roomId, recordRecentRoom]);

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
        setRoomStatus("idle");
      }

      if (socket.connected) {
        socket.emit("room:join", {
          roomId: targetRoomId,
          username: "Developer",
        });
      }
    },
    []
  );

  useEffect(() => {
    loadRoomAndJoin(roomId);
  }, [roomId, loadRoomAndJoin]);

  useEffect(() => {
    setSocketConnected(socket.connected);

    const handleConnect = () => {
      setSocketConnected(true);
      socket.emit("room:join", { roomId, username: "Developer" });
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
      setOnlineUsers([]);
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
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleDisconnect);
    socket.on("code:update", handleCodeUpdate);
    socket.on("room:users", handleRoomUsers);
    socket.on("runtime:mode", handleRuntimeMode);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleDisconnect);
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

  const handleSnapshotRestored = useCallback(
    async (restoreResponse) => {
      let restoredFiles = normalizeRoomFiles(restoreResponse);
      if (!restoredFiles) {
        try {
          const freshRoom = await getRoom(roomId);
          restoredFiles = normalizeRoomFiles(freshRoom);
        } catch {
          restoredFiles = null;
        }
      }

      if (restoredFiles && restoredFiles.length > 0) {
        setFiles(restoredFiles);
        const names = restoredFiles.map((f) => f.name);
        setOpenTabNames(names.slice(0, 4));
        setActiveFileName((prev) =>
          prev && names.includes(prev) ? prev : names[0]
        );
        setRoomStatus("synced");
        setSaveStatus("Saved");

        if (socket.connected) {
          restoredFiles.forEach((file) => {
            socket.emit("code:change", {
              roomId,
              fileName: file.name,
              content: file.content,
            });
          });
        }
      }
    },
    [roomId]
  );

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

  const handleExecutionStateChange = useCallback((next = {}) => {
    const nextRunning = Boolean(next.isRunning);
    const nextStopping = Boolean(next.isStopping);
    setExecState((prev) =>
      prev.isRunning === nextRunning && prev.isStopping === nextStopping
        ? prev
        : { isRunning: nextRunning, isStopping: nextStopping }
    );
  }, []);

  const handleRunCode = () => {
    const current = files.find((f) => f.name === activeFileName);
    if (!current || execState.isRunning) return;

    const reqId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    if (runtimeMode === "wasm") {
      setWasmRunRequest({
        id: reqId,
        filename: current.name,
        language: current.language,
        code: current.content,
      });
      return;
    }

    if (!socket.connected) return;

    setDockerRunRequest({
      id: reqId,
      filename: current.name,
    });

    socket.emit("code:run", {
      roomId,
      language: current.language,
      code: current.content,
      filename: current.name,
      mode: runtimeMode,
    });
  };

  const handleStopCode = () => {
    if (!execState.isRunning || execState.isStopping) return;

    setStopRequest({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      filename: activeFileName || undefined,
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
      ? { bg: "#07140d", color: "#4ade80", border: "#166534" }
      : saveStatus === "Unsaved"
      ? { bg: "#1a1204", color: "#fbbf24", border: "#78350f" }
      : saveStatus === "Error"
      ? { bg: "#1c070a", color: "#f87171", border: "#7f1d1d" }
      : { bg: "#07121e", color: "#38bdf8", border: "#075985" };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
        fontFamily:
          'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        overflow: "hidden",
      }}
    >
      {/* Top Toolbar - responsive single-row alignment on narrow/half screens */}
      <header
        style={{
          minHeight: "48px",
          flexShrink: 0,
          backgroundColor: "var(--bg-canvas)",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 12px",
          gap: "10px",
          flexWrap: "nowrap",
          overflowX: "auto",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            minWidth: 0,
            flex: "1 1 auto",
            flexWrap: "nowrap",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "7px",
              flexShrink: 0,
            }}
          >
            <span
              style={{
                width: "9px",
                height: "9px",
                borderRadius: "50%",
                backgroundColor: "var(--accent)",
                boxShadow: "0 0 8px rgba(56, 189, 248, 0.55)",
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontWeight: 700,
                fontSize: "14px",
                letterSpacing: "-0.01em",
                color: "#ffffff",
                whiteSpace: "nowrap",
              }}
            >
              Cloud IDE Platform
            </span>
          </div>

          <form
            onSubmit={handleJoinRoom}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "5px",
              flexShrink: 0,
            }}
          >
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="Room ID"
              style={{
                width: "118px",
                padding: "5px 8px",
                fontSize: "12px",
                fontFamily: "monospace",
                backgroundColor: "var(--bg-control)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-default)",
                borderRadius: "6px",
                outline: "none",
              }}
            />
            <button
              type="submit"
              style={{
                padding: "5px 10px",
                fontSize: "12px",
                fontWeight: 500,
                backgroundColor: "var(--bg-control)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-default)",
                borderRadius: "6px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Join
            </button>
            <button
              type="button"
              onClick={handleCreateNewRoom}
              style={{
                padding: "5px 10px",
                fontSize: "12px",
                fontWeight: 600,
                backgroundColor: "var(--accent-solid)",
                color: "#ffffff",
                border: "1px solid #0369a1",
                borderRadius: "6px",
                cursor: "pointer",
                whiteSpace: "nowrap",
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
              whiteSpace: "nowrap",
              flexShrink: 0,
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
              backgroundColor: socketConnected
                ? "var(--bg-control)"
                : "#1c070a",
              color: socketConnected ? "var(--success)" : "var(--danger)",
              border: socketConnected
                ? "1px solid #166534"
                : "1px solid #7f1d1d",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            {socketConnected
              ? `${onlineUsers.length || 1} online • ${roomStatus}`
              : `Offline • ${roomStatus}`}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={handleRunCode}
            disabled={!activeFile || execState.isRunning}
            style={{
              padding: "6px 12px",
              backgroundColor:
                activeFile && !execState.isRunning
                  ? "#16a34a"
                  : "var(--bg-control)",
              color: activeFile && !execState.isRunning ? "#ffffff" : "#52525b",
              border:
                activeFile && !execState.isRunning
                  ? "1px solid #16a34a"
                  : "1px solid var(--border-subtle)",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 600,
              cursor:
                activeFile && !execState.isRunning ? "pointer" : "not-allowed",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            ▶ Run ({runtimeMode.toUpperCase()})
          </button>

          <button
            type="button"
            onClick={handleStopCode}
            disabled={!execState.isRunning || execState.isStopping}
            title="Stop running code execution"
            style={{
              padding: "6px 12px",
              backgroundColor: !execState.isRunning
                ? "var(--bg-control)"
                : execState.isStopping
                ? "#450a0a"
                : "#dc2626",
              color: !execState.isRunning
                ? "#52525b"
                : execState.isStopping
                ? "#fecaca"
                : "#ffffff",
              border: execState.isStopping
                ? "1px solid #991b1b"
                : !execState.isRunning
                ? "1px solid var(--border-subtle)"
                : "1px solid #dc2626",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 600,
              cursor:
                execState.isRunning && !execState.isStopping
                  ? "pointer"
                  : "not-allowed",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            {execState.isStopping ? "Stopping..." : "■ Stop"}
          </button>

          <button
            type="button"
            onClick={() => setIsReplayOpen(true)}
            title="Open revision history & time-travel replay"
            style={{
              padding: "6px 12px",
              backgroundColor: "var(--bg-control)",
              color: "var(--accent)",
              border: "1px solid var(--border-strong)",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
              flexShrink: 0,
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
          backgroundColor: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-subtle)",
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
              color: "var(--text-muted)",
              textTransform: "uppercase",
              marginRight: "4px",
              whiteSpace: "nowrap",
            }}
          >
            Recent Rooms:
          </span>

          {recentRooms.length === 0 ? (
            <span style={{ fontSize: "11.5px", color: "#71717a" }}>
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
                    backgroundColor: isCurrent
                      ? "var(--bg-control)"
                      : "var(--bg-canvas)",
                    color: isCurrent
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                    border: isCurrent
                      ? "1px solid var(--accent-solid)"
                      : "1px solid var(--border-default)",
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
              background: "var(--bg-control)",
              border: "1px solid var(--border-default)",
              borderRadius: "5px",
              color: "var(--text-muted)",
              fontSize: "11px",
              padding: "2px 8px",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Clear history
          </button>
        )}
      </div>

      {/* Workspace */}
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        {/* File Explorer */}
        <aside
          style={{
            width: "220px",
            flexShrink: 0,
            backgroundColor: "var(--bg-sidebar)",
            borderRight: "1px solid var(--border-subtle)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              padding: "10px 12px",
              borderBottom: "1px solid var(--border-subtle)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "0.06em",
                color: "var(--text-muted)",
                textTransform: "uppercase",
              }}
            >
              Files
            </span>
            <button
              type="button"
              onClick={() => setIsCreatingFile((prev) => !prev)}
              style={{
                padding: "2px 7px",
                fontSize: "11px",
                backgroundColor: "var(--bg-control)",
                color: "var(--text-secondary)",
                border: "1px solid var(--border-default)",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              + File
            </button>
          </div>

          {isCreatingFile && (
            <form
              onSubmit={handleCreateFile}
              style={{
                padding: "8px",
                borderBottom: "1px solid var(--border-subtle)",
                display: "flex",
                gap: "4px",
              }}
            >
              <input
                type="text"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder="app.py"
                autoFocus
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "4px 6px",
                  fontSize: "11.5px",
                  fontFamily: "monospace",
                  backgroundColor: "var(--bg-control)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-default)",
                  borderRadius: "4px",
                  outline: "none",
                }}
              />
              <button
                type="submit"
                style={{
                  padding: "4px 7px",
                  fontSize: "11px",
                  backgroundColor: "var(--accent-solid)",
                  color: "#ffffff",
                  border: "1px solid #0369a1",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Add
              </button>
            </form>
          )}

          <div style={{ flex: 1, overflowY: "auto", padding: "6px" }}>
            {files.map((file) => {
              const isActive = file.name === activeFileName;
              const isHovered = file.name === hoveredFileName;
              return (
                <div
                  key={file.name}
                  className="file-row"
                  onClick={() => handleOpenFile(file.name)}
                  onMouseEnter={() => setHoveredFileName(file.name)}
                  onMouseLeave={() => setHoveredFileName(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "6px 8px 6px 6px",
                    marginBottom: "2px",
                    borderRadius: "5px",
                    borderLeft: isActive
                      ? "2px solid var(--accent)"
                      : "2px solid transparent",
                    fontSize: "12px",
                    fontFamily: "monospace",
                    cursor: "pointer",
                    backgroundColor: isActive
                      ? "var(--bg-control)"
                      : isHovered
                      ? "var(--bg-panel)"
                      : "transparent",
                    color: isActive ? "#ffffff" : "var(--text-secondary)",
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
                    className="file-delete-btn"
                    title={`Delete ${file.name}`}
                    onClick={(e) => handleDeleteFile(e, file.name)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      fontSize: "12px",
                      lineHeight: 1,
                      padding: "0 2px",
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Editor + Terminal */}
        <main
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ flex: 1, minHeight: 0 }}>
            <EditorPane
              openFiles={openFiles}
              activeFile={activeFile}
              onSelectTab={handleOpenFile}
              onCloseTab={handleCloseTab}
              onCodeChange={handleCodeChange}
            />
          </div>

          <div
            style={{
              height: "230px",
              flexShrink: 0,
              borderTop: "1px solid var(--border-default)",
            }}
          >
            <TerminalPane
              roomId={roomId}
              runtimeMode={runtimeMode}
              onRuntimeModeChange={setRuntimeMode}
              wasmRunRequest={wasmRunRequest}
              dockerRunRequest={dockerRunRequest}
              stopRequest={stopRequest}
              onExecutionStateChange={handleExecutionStateChange}
            />
          </div>
        </main>
      </div>

      <ReplayDrawer
        isOpen={isReplayOpen}
        onClose={() => setIsReplayOpen(false)}
        roomId={roomId}
        onRestored={handleSnapshotRestored}
      />
    </div>
  );
}