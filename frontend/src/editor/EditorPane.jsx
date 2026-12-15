import Editor from "@monaco-editor/react";

export default function EditorPane({
  openFiles = [],
  activeFile,
  dirtyFiles = [],
  onSelectTab,
  onCloseTab,
  onCodeChange,
}) {
  const dirtySet = new Set(Array.isArray(dirtyFiles) ? dirtyFiles : Array.from(dirtyFiles || []));

  if (!activeFile) {
    return (
      <div
        style={{
          flex: 1,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          backgroundColor: "#14171f",
          color: "#8b93a7",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          fontSize: "13px",
        }}
      >
        <div
          style={{
            padding: "10px 16px",
            borderRadius: "8px",
            border: "1px dashed #2a3040",
            backgroundColor: "#191d27",
          }}
        >
          Select a file from Explorer to open a tab
        </div>
      </div>
    );
  }

  const lineCount = (activeFile.content ?? "").split("\n").length;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        backgroundColor: "#14171f",
        color: "#e2e6ef",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      }}
    >
      {/* Multi-file Tabs */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          backgroundColor: "#191d27",
          borderBottom: "1px solid #262c3a",
          overflowX: "auto",
          minHeight: "38px",
        }}
      >
        {openFiles.map((file) => {
          const isActive = file.name === activeFile.name;
          const isDirty = dirtySet.has(file.name);

          return (
            <div
              key={file.name}
              onClick={() => onSelectTab(file.name)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 12px",
                cursor: "pointer",
                backgroundColor: isActive ? "#1e222d" : "transparent",
                color: isActive ? "#ffffff" : "#9aa3b8",
                borderRight: "1px solid #262c3a",
                borderTop: isActive ? "2px solid #3b82f6" : "2px solid transparent",
                fontSize: "12.5px",
                transition: "background-color 0.15s ease, color 0.15s ease",
                whiteSpace: "nowrap",
              }}
            >
              <span>{file.name}</span>
              {isDirty && (
                <span
                  title="Unsaved changes"
                  style={{
                    width: "7px",
                    height: "7px",
                    borderRadius: "50%",
                    backgroundColor: "#f59e0b",
                    display: "inline-block",
                  }}
                />
              )}
              <button
                type="button"
                title="Close tab"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(file.name);
                }}
                style={{
                  background: "transparent",
                  border: "none",
                  borderRadius: "4px",
                  color: "#9aa3b8",
                  cursor: "pointer",
                  fontSize: "14px",
                  lineHeight: 1,
                  padding: "1px 4px",
                }}
              >
                ×
              </button>
            </div>
          );
        })}

        <span
          style={{
            marginLeft: "auto",
            padding: "0 12px",
            fontSize: "11px",
            letterSpacing: "0.06em",
            color: "#8b93a7",
            backgroundColor: "#14171f",
            borderLeft: "1px solid #262c3a",
            height: "100%",
            display: "flex",
            alignItems: "center",
            textTransform: "uppercase",
          }}
        >
          {activeFile.language}
        </span>
      </div>

      {/* Monaco Editor (@monaco-editor/react) */}
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
        <Editor
          height="100%"
          theme="vs-dark"
          path={activeFile.name}
          language={activeFile.language}
          value={activeFile.content}
          keepCurrentModel
          onChange={(value) => onCodeChange(activeFile.name, value ?? "")}
          options={{
            fontSize: 14,
            minimap: { enabled: false },
            automaticLayout: true,
            scrollBeyondLastLine: false,
            tabSize: 2,
          }}
        />
      </div>

      {/* Status Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "5px 12px",
          backgroundColor: "#1d4ed8",
          color: "#ffffff",
          fontSize: "11.5px",
          borderTop: "1px solid #2563eb",
        }}
      >
        <span style={{ fontWeight: 500 }}>{activeFile.name}</span>
        <span>
          Lines: {lineCount} | {String(activeFile.language || "").toUpperCase()}
        </span>
      </div>
    </div>
  );
}