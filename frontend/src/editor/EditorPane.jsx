import Editor from "@monaco-editor/react";

function handleEditorWillMount(monaco) {
  monaco.editor.defineTheme("pure-black", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#000000",
      "editorGutter.background": "#000000",
      "editor.lineHighlightBackground": "#0a0a0a",
      "editorLineNumber.foreground": "#52525b",
      "editorLineNumber.activeForeground": "#a1a1aa",
      "editor.selectionBackground": "#0284c755",
      "editorCursor.foreground": "#38bdf8",
    },
  });
}

export default function EditorPane({
  openFiles = [],
  activeFile,
  dirtyFiles = [],
  onSelectTab,
  onCloseTab,
  onCodeChange,
}) {
  const dirtySet = new Set(
    Array.isArray(dirtyFiles) ? dirtyFiles : Array.from(dirtyFiles || [])
  );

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
          backgroundColor: "var(--bg-canvas)",
          color: "var(--text-muted)",
          fontFamily:
            "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          fontSize: "13px",
        }}
      >
        <div
          style={{
            padding: "10px 16px",
            borderRadius: "8px",
            border: "1px dashed var(--border-default)",
            backgroundColor: "var(--bg-panel)",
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
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
        fontFamily:
          "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      }}
    >
      {/* Multi-file Tabs */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          backgroundColor: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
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
                backgroundColor: isActive ? "var(--bg-canvas)" : "transparent",
                color: isActive ? "#ffffff" : "var(--text-muted)",
                borderRight: isActive
                  ? "1px solid var(--border-default)"
                  : "1px solid var(--border-subtle)",
                borderTop: isActive
                  ? "2px solid var(--accent)"
                  : "2px solid transparent",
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
                    backgroundColor: "#fbbf24",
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
                  color: "var(--text-muted)",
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
            color: "var(--text-muted)",
            backgroundColor: "var(--bg-panel)",
            borderLeft: "1px solid var(--border-default)",
            alignSelf: "stretch",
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
          theme="pure-black"
          beforeMount={handleEditorWillMount}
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
          backgroundColor: "var(--bg-sidebar)",
          color: "var(--text-secondary)",
          fontSize: "11.5px",
          borderTop: "1px solid var(--border-default)",
        }}
      >
        <span style={{ fontWeight: 500, color: "var(--accent)" }}>
          {activeFile.name}
        </span>
        <span style={{ color: "var(--text-muted)" }}>
          Lines: {lineCount} | {String(activeFile.language || "").toUpperCase()}
        </span>
      </div>
    </div>
  );
}