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

function getInitialRoomId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("room")?.trim() || "demo-room";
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
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [runtimeMode, setRuntimeMode] = useState("docker");

  const [files, setFiles] = useState(INITIAL_FILES);
  const [openTabNames, setOpenTabNames] = useState(["main.py", "index.js"]);
  const [activeFileName, setActiveFileName] = useState("main.py");
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");

  const [roomStatus, setRoomStatus] = useState("idle"); // idle | loading | synced | error
  const [saveStatus, setSaveStatus] = useState("Saved"); // Saved | Saving... | Unsaved | Error

  // Sync ?room= URL parameter whenever roomId changes
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("room", roomId);
    window.history.replaceState({}, "", url.toString());
  }, [roomId]);

  // Load room data from backend API and join socket room
  const loadRoomAndJoin = useCallback(async (targetRoomId, { createIfMissing = false } = {}) => {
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
  }, []);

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
    if (cleaned === roomId) {
      loadRoomAndJoin(cleaned, { createIfMissing: true });
      return;
    }
    setRoomId(cleaned);
  };

  const handleCreateNewRoom = async () => {
    const generatedId = `room-${Math.random().toString(36).slice(2, 7)}`;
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
    if (!current || !socket.connected) return;

    socket.emit("code:run", {
      roomId,
      language: current.language,
      code: current.content,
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

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: "#141414",
        color: "#e0e0e0",
        fontFamily: "sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Top Toolbar */}
      <header
        style={{
          height: "44px",
          flexShrink: 0,
          backgroundColor: "#1f1f1f",
          borderBottom: "1px solid #333",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 16px",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontWeight: "bold", fontSize: "14px", color: "#fff" }}>
            Cloud IDE Platform
          </span>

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
                width: "130px",
                padding: "4px 8px",
                fontSize: "12px",
                backgroundColor: "#141414",
                color: "#fff",
                border: "1px solid #3d3d3d",
                borderRadius: "4px",
              }}
            />
            <button
              type="submit"
              style={{
                padding: "4px 10px",
                fontSize: "12px",
                backgroundColor: "#2d2d2d",
                color: "#e0e0e0",
                border: "1px solid #444",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              Join
            </button>
            <button
              type="button"
              onClick={handleCreateNewRoom}
              style={{
                padding: "4px 10px",
                fontSize: "12px",
                backgroundColor: "#2563eb",
                color: "#fff",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              New Room
            </button>
          </form>

          <button
            type="button"
            onClick={handleSaveFiles}
            style={{
              padding: "4px 10px",
              fontSize: "12px",
              backgroundColor: "#2d2d2d",
              color: "#e0e0e0",
              border: "1px solid #444",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Save ({saveStatus})
          </button>

          <span
            style={{
              fontSize: "11px",
              padding: "2px 8px",
              borderRadius: "10px",
              backgroundColor: "#1e3a2f",
              color: "#4ade80",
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
              backgroundColor: activeFile ? "#16a34a" : "#2a2a2a",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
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
              backgroundColor: "#2a2a2a",
              color: "#777",
              border: "1px solid #3d3d3d",
              borderRadius: "4px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "not-allowed",
            }}
          >
            Replay
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
        {/* Left File Tree */}
        <aside
          style={{
            width: "200px",
            flexShrink: 0,
            backgroundColor: "#181818",
            borderRight: "1px solid #333",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              padding: "10px 14px",
              fontSize: "11px",
              fontWeight: "bold",
              letterSpacing: "0.8px",
              color: "#888",
              borderBottom: "1px solid #262626",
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
                background: "#2a2d2e",
                color: "#fff",
                border: "1px solid #444",
                borderRadius: "3px",
                padding: "2px 6px",
                fontSize: "11px",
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
                gap: "4px",
                padding: "8px 10px",
                borderBottom: "1px solid #262626",
                backgroundColor: "#1f1f1f",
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
                  padding: "4px 6px",
                  fontSize: "12px",
                  backgroundColor: "#141414",
                  color: "#fff",
                  border: "1px solid #007acc",
                  borderRadius: "3px",
                }}
              />
              <button
                type="submit"
                style={{
                  padding: "4px 8px",
                  fontSize: "11px",
                  backgroundColor: "#007acc",
                  color: "#fff",
                  border: "none",
                  borderRadius: "3px",
                  cursor: "pointer",
                }}
              >
                Add
              </button>
            </form>
          )}

          <div style={{ padding: "8px 0" }}>
            {files.map((file) => {
              const isSelected = file.name === activeFileName;
              return (
                <div
                  key={file.name}
                  onClick={() => handleOpenFile(file.name)}
                  style={{
                    padding: "7px 14px",
                    cursor: "pointer",
                    fontSize: "13px",
                    fontFamily: "monospace",
                    backgroundColor: isSelected ? "#2a2d2e" : "transparent",
                    color: isSelected ? "#ffffff" : "#cccccc",
                    borderLeft: isSelected
                      ? "2px solid #007acc"
                      : "2px solid transparent",
                  }}
                >
                  {file.name}
                </div>
              );
            })}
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
            }}
          >
            <TerminalPane roomId={roomId} username="Developer" />
          </div>
        </div>
      </div>
    </div>
  );
}