import { useCallback, useEffect, useState } from "react";
import {
  getRoomHistory,
  getRoomSnapshot,
  restoreRoomSnapshot,
} from "../services/roomApi";

function formatTimestamp(savedAt) {
  if (!savedAt) return "Unknown time";
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return String(savedAt);
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function ReplayDrawer({
  isOpen,
  onClose,
  roomId,
  onRestored,
}) {
  const [snapshots, setSnapshots] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");

  const [selectedId, setSelectedId] = useState(null);
  const [previewSnapshot, setPreviewSnapshot] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [activePreviewFile, setActivePreviewFile] = useState("");

  const [restoring, setRestoring] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState("");

  const fetchHistory = useCallback(async () => {
    if (!roomId) return;
    setLoadingList(true);
    setListError("");
    setRestoreMessage("");
    try {
      const data = await getRoomHistory(roomId);
      const list = Array.isArray(data?.snapshots) ? data.snapshots : [];
      setSnapshots(list);
      if (list.length > 0) {
        setSelectedId((prev) =>
          prev && list.some((s) => s.snapshotId === prev)
            ? prev
            : list[0].snapshotId
        );
      } else {
        setSelectedId(null);
        setPreviewSnapshot(null);
      }
    } catch (err) {
      setListError(err?.message || "Failed to load history snapshots.");
      setSnapshots([]);
    } finally {
      setLoadingList(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (isOpen) {
      fetchHistory();
    }
  }, [isOpen, fetchHistory]);

  useEffect(() => {
    if (!isOpen || !roomId || !selectedId) return;

    let cancelled = false;
    setLoadingPreview(true);
    setPreviewError("");

    getRoomSnapshot(roomId, selectedId)
      .then((data) => {
        if (cancelled) return;
        const snap = data?.snapshot || null;
        setPreviewSnapshot(snap);
        const firstFile = snap?.files?.[0]?.name || "";
        setActivePreviewFile(firstFile);
      })
      .catch((err) => {
        if (cancelled) return;
        setPreviewError(err?.message || "Failed to load snapshot preview.");
        setPreviewSnapshot(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, roomId, selectedId]);

  const handleRestore = async () => {
    if (!roomId || !selectedId || restoring) return;
    setRestoring(true);
    setRestoreMessage("");
    setPreviewError("");

    try {
      const data = await restoreRoomSnapshot(roomId, selectedId);
      setRestoreMessage(data?.message || "Snapshot restored successfully.");
      if (typeof onRestored === "function") {
        await onRestored(data);
      }
      await fetchHistory();
    } catch (err) {
      setPreviewError(err?.message || "Failed to restore snapshot.");
    } finally {
      setRestoring(false);
    }
  };

  if (!isOpen) return null;

  const previewFiles = Array.isArray(previewSnapshot?.files)
    ? previewSnapshot.files
    : [];
  const currentPreviewFileObj =
    previewFiles.find((f) => f.name === activePreviewFile) ||
    previewFiles[0] ||
    null;
  const restoreDisabled = !selectedId || restoring || loadingPreview;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        justifyContent: "flex-end",
        backgroundColor: "rgba(0, 0, 0, 0.78)",
      }}
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(760px, 95vw)",
          height: "100%",
          backgroundColor: "var(--bg-canvas)",
          borderLeft: "1px solid var(--border-default)",
          display: "flex",
          flexDirection: "column",
          color: "var(--text-primary)",
          boxShadow: "-16px 0 40px rgba(0, 0, 0, 0.85)",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid var(--border-default)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            backgroundColor: "var(--bg-panel)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "14px", fontWeight: 700, color: "#ffffff" }}>
              Revision History &amp; Replay
            </div>
            <div
              style={{
                fontSize: "11.5px",
                color: "var(--text-muted)",
                fontFamily: "monospace",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              Room: {roomId} • Latest 25 snapshots
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              onClick={fetchHistory}
              disabled={loadingList}
              style={{
                padding: "5px 10px",
                fontSize: "12px",
                backgroundColor: "var(--bg-control)",
                color: loadingList ? "#52525b" : "var(--text-primary)",
                border: "1px solid var(--border-default)",
                borderRadius: "6px",
                cursor: loadingList ? "not-allowed" : "pointer",
              }}
            >
              {loadingList ? "Refreshing..." : "Refresh"}
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "5px 10px",
                fontSize: "12px",
                backgroundColor: "var(--bg-control)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-strong)",
                borderRadius: "6px",
                cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Body: Left Snapshot List + Right Preview */}
        <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
          {/* Snapshots List */}
          <div
            style={{
              width: "260px",
              flexShrink: 0,
              borderRight: "1px solid var(--border-default)",
              overflowY: "auto",
              backgroundColor: "var(--bg-sidebar)",
            }}
          >
            {loadingList ? (
              <div
                style={{
                  padding: "16px",
                  fontSize: "12px",
                  color: "var(--text-muted)",
                }}
              >
                Loading snapshots...
              </div>
            ) : listError ? (
              <div
                style={{
                  padding: "16px",
                  fontSize: "12px",
                  color: "var(--danger)",
                }}
              >
                {listError}
              </div>
            ) : snapshots.length === 0 ? (
              <div
                style={{
                  padding: "16px",
                  fontSize: "12px",
                  color: "var(--text-muted)",
                }}
              >
                No saved snapshots yet. Click <strong>Save</strong> to create one.
              </div>
            ) : (
              snapshots.map((snap, idx) => {
                const active = snap.snapshotId === selectedId;
                return (
                  <button
                    key={snap.snapshotId || idx}
                    type="button"
                    onClick={() => {
                      setSelectedId(snap.snapshotId);
                      setRestoreMessage("");
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "11px 13px",
                      border: "none",
                      borderBottom: "1px solid var(--border-subtle)",
                      borderLeft: active
                        ? "2px solid var(--accent)"
                        : "2px solid transparent",
                      backgroundColor: active ? "var(--bg-control)" : "transparent",
                      color: active ? "#ffffff" : "var(--text-secondary)",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "12px",
                        fontWeight: 600,
                      }}
                    >
                      <span>Snapshot #{snapshots.length - idx}</span>
                      <span
                        style={{ color: "var(--text-muted)", fontSize: "11px" }}
                      >
                        {snap.fileCount ?? 0} files
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: "var(--text-muted)",
                        marginTop: "3px",
                      }}
                    >
                      {formatTimestamp(snap.savedAt)}
                    </div>
                    {Array.isArray(snap.fileNames) && snap.fileNames.length > 0 && (
                      <div
                        style={{
                          fontSize: "10.5px",
                          fontFamily: "monospace",
                          color: "var(--accent)",
                          marginTop: "5px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {snap.fileNames.join(", ")}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Preview Pane */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            {/* Preview Toolbar */}
            <div
              style={{
                padding: "10px 14px",
                borderBottom: "1px solid var(--border-default)",
                backgroundColor: "var(--bg-panel)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {previewFiles.map((file) => {
                  const isTabActive = currentPreviewFileObj?.name === file.name;
                  return (
                    <button
                      key={file.name}
                      type="button"
                      onClick={() => setActivePreviewFile(file.name)}
                      style={{
                        padding: "4px 9px",
                        fontSize: "11.5px",
                        fontFamily: "monospace",
                        borderRadius: "5px",
                        border: isTabActive
                          ? "1px solid var(--accent-solid)"
                          : "1px solid var(--border-default)",
                        backgroundColor: isTabActive
                          ? "var(--bg-control)"
                          : "var(--bg-canvas)",
                        color: isTabActive
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                        cursor: "pointer",
                      }}
                    >
                      {file.name}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleRestore}
                disabled={restoreDisabled}
                style={{
                  padding: "6px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "6px",
                  border: restoreDisabled
                    ? "1px solid var(--border-subtle)"
                    : "1px solid #0369a1",
                  backgroundColor: restoreDisabled
                    ? "var(--bg-control)"
                    : "var(--accent-solid)",
                  color: restoreDisabled ? "#52525b" : "#ffffff",
                  cursor: restoreDisabled ? "not-allowed" : "pointer",
                }}
              >
                {restoring ? "Restoring..." : "Restore to Editor"}
              </button>
            </div>

            {restoreMessage && (
              <div
                style={{
                  padding: "8px 14px",
                  fontSize: "12px",
                  backgroundColor: "#07140d",
                  color: "var(--success)",
                  borderBottom: "1px solid #166534",
                }}
              >
                {restoreMessage}
              </div>
            )}

            {previewError && (
              <div
                style={{
                  padding: "8px 14px",
                  fontSize: "12px",
                  backgroundColor: "#1c070a",
                  color: "var(--danger)",
                  borderBottom: "1px solid #7f1d1d",
                }}
              >
                {previewError}
              </div>
            )}

            <div style={{ flex: 1, minHeight: 0, overflow: "auto", padding: "14px" }}>
              {loadingPreview ? (
                <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                  Loading snapshot preview...
                </div>
              ) : !currentPreviewFileObj ? (
                <div style={{ fontSize: "12px", color: "#71717a" }}>
                  Select a snapshot to preview its code.
                </div>
              ) : (
                <pre
                  style={{
                    margin: 0,
                    fontSize: "12.5px",
                    lineHeight: 1.55,
                    fontFamily: "monospace",
                    color: "var(--text-primary)",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {currentPreviewFileObj.content ?? ""}
                </pre>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}