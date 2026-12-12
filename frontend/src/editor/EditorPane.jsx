import Editor from "@monaco-editor/react";

export default function EditorPane({
  openFiles,
  activeFile,
  onSelectTab,
  onCloseTab,
  onCodeChange,
}) {
  if (!activeFile) {
    return (
      <div
        style={{
          flex: 1,
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#1e1e1e",
          color: "#888",
          fontFamily: "monospace",
        }}
      >
        Select a file from Explorer to open a tab
      </div>
    );
  }

  const lineCount = activeFile.content.split("\n").length;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        backgroundColor: "#1e1e1e",
        color: "#d4d4d4",
        fontFamily: "monospace",
      }}
    >
      {/* Multi-file Tabs */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          backgroundColor: "#252526",
          borderBottom: "1px solid #333",
          overflowX: "auto",
        }}
      >
        {openFiles.map((file) => {
          const isActive = file.name === activeFile.name;
          return (
            <div
              key={file.name}
              onClick={() => onSelectTab(file.name)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 14px",
                cursor: "pointer",
                backgroundColor: isActive ? "#1e1e1e" : "#2d2d2d",
                color: isActive ? "#ffffff" : "#9e9e9e",
                borderRight: "1px solid #333",
                borderTop: isActive ? "2px solid #007acc" : "2px solid transparent",
                fontSize: "13px",
              }}
            >
              <span>{file.name}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(file.name);
                }}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#9e9e9e",
                  cursor: "pointer",
                  fontSize: "14px",
                  lineHeight: 1,
                  padding: "0 2px",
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
            paddingRight: "12px",
            fontSize: "11px",
            color: "#858585",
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
          padding: "4px 12px",
          backgroundColor: "#007acc",
          color: "#ffffff",
          fontSize: "12px",
        }}
      >
        <span>{activeFile.name}</span>
        <span>
          Lines: {lineCount} | {activeFile.language.toUpperCase()}
        </span>
      </div>
    </div>
  );
}