import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import socket from '../shared/socket';

export default function TerminalPane({
  roomId = 'demo-room',
  username = 'Developer',
}) {
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const fitAddonRef = useRef(null);

  const [connected, setConnected] = useState(socket.connected);
  const [runtimeMode, setRuntimeMode] = useState('docker');
  const [isRunning, setIsRunning] = useState(false);
  const [latencyMs, setLatencyMs] = useState(null);
  const [stats, setStats] = useState({
    cpu: '0.0',
    memMB: 0,
    memLimitMB: 256,
    execTimeMs: null,
  });

  useEffect(() => {
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, monospace",
      theme: {
        background: '#181818',
        foreground: '#e4e4e7',
        cursor: '#38bdf8',
        selectionBackground: 'rgba(56, 189, 248, 0.25)',
      },
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    if (containerRef.current) {
      term.open(containerRef.current);
      fitAddon.fit();
    }

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    term.writeln('\x1b[36mCloud IDE Terminal Ready\x1b[0m');
    term.writeln(`Room: \x1b[33m${roomId}\x1b[0m | Waiting for shell stream...\r\n`);

    const handleConnect = () => {
      setConnected(true);
      socket.emit('room:join', { roomId, username });
      if (fitAddonRef.current && termRef.current) {
        fitAddonRef.current.fit();
        socket.emit('terminal:resize', {
          roomId,
          cols: termRef.current.cols,
          rows: termRef.current.rows,
        });
      }
    };

    const handleDisconnect = () => {
      setConnected(false);
      setIsRunning(false);
    };

    const handleTerminalOutput = (payload) => {
      const isObj = payload && typeof payload === 'object';
      const text = typeof payload === 'string' ? payload : payload?.data ?? '';
      const stream = isObj ? payload.stream : 'stdout';
      if (!text) return;

      setIsRunning(true);
      if (stream === 'stderr') {
        term.write(`\x1b[31m${text}\x1b[0m`);
      } else {
        term.write(text);
      }
    };

    const handleTerminalTelemetry = (payload) => {
      if (!payload || typeof payload !== 'object') return;
      setStats((prev) => ({
        cpu:
          payload.cpuPercent !== undefined
            ? Number(payload.cpuPercent).toFixed(1)
            : payload.cpu ?? prev.cpu,
        memMB:
          payload.ramMb !== undefined
            ? Math.round(payload.ramMb)
            : payload.memMB ?? prev.memMB,
        memLimitMB: payload.memLimitMB ?? prev.memLimitMB,
        execTimeMs:
          payload.execTimeMs !== undefined
            ? Math.round(payload.execTimeMs)
            : prev.execTimeMs,
      }));
    };

    const handleTerminalExit = (payload = {}) => {
      const code = payload?.exitCode ?? 0;
      setIsRunning(false);
      if (code === 0) {
        term.writeln('\r\n\x1b[32m[Process exited with code 0]\x1b[0m\r\n');
      } else {
        term.writeln(`\r\n\x1b[31m[Process exited with code ${code}]\x1b[0m\r\n`);
      }
    };

    const handleRunStarted = () => {
      setIsRunning(true);
      term.writeln('\x1b[90m--- Executing code ---\x1b[0m');
    };

    const handleRuntimeMode = ({ mode } = {}) => {
      if (mode) setRuntimeMode(mode);
    };

    if (socket.connected) {
      handleConnect();
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('code:run', handleRunStarted);
    socket.on('terminal:output', handleTerminalOutput);
    socket.on('terminal:telemetry', handleTerminalTelemetry);
    socket.on('container:stats', handleTerminalTelemetry);
    socket.on('terminal:exit', handleTerminalExit);
    socket.on('runtime:mode', handleRuntimeMode);

    // Pipe interactive keystrokes to backend (with offline echo fallback)
    const onDataDisposable = term.onData((data) => {
      if (socket.connected) {
        socket.emit('terminal:input', { roomId, data });
      } else {
        if (data === '\r') {
          term.write('\r\n\x1b[90m[offline] backend not connected\x1b[0m\r\n');
        } else if (data === '\u007F') {
          term.write('\b \b');
        } else {
          term.write(data);
        }
      }
    });

    // Resize xterm cleanly when window or split pane changes
    const resizeObserver = new ResizeObserver(() => {
      if (!fitAddonRef.current || !termRef.current) return;
      try {
        fitAddonRef.current.fit();
        if (socket.connected) {
          socket.emit('terminal:resize', {
            roomId,
            cols: termRef.current.cols,
            rows: termRef.current.rows,
          });
        }
      } catch {
        // Ignore transient resize errors while hidden
      }
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    // Ping telemetry every 5 seconds
    const pingInterval = setInterval(() => {
      if (!socket.connected) return;
      const sentAt = Date.now();
      socket.emit('telemetry:ping', sentAt, () => {
        setLatencyMs(Date.now() - sentAt);
      });
    }, 5000);

    return () => {
      clearInterval(pingInterval);
      resizeObserver.disconnect();
      onDataDisposable.dispose();
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('code:run', handleRunStarted);
      socket.off('terminal:output', handleTerminalOutput);
      socket.off('terminal:telemetry', handleTerminalTelemetry);
      socket.off('container:stats', handleTerminalTelemetry);
      socket.off('terminal:exit', handleTerminalExit);
      socket.off('runtime:mode', handleRuntimeMode);
      term.dispose();
    };
  }, [roomId, username]);

  const handleModeSwitch = (nextMode) => {
    setRuntimeMode(nextMode);
    socket.emit('runtime:switch', { roomId, mode: nextMode });
  };

  const handleClear = () => {
    termRef.current?.clear();
    setIsRunning(false);
    setStats((prev) => ({
      ...prev,
      cpu: '0.0',
      memMB: 0,
      execTimeMs: null,
    }));
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        backgroundColor: '#181818',
        color: '#d4d4d8',
        borderTop: '1px solid #2e2e32',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Terminal Toolbar & Telemetry Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 12px',
          backgroundColor: '#202023',
          borderBottom: '1px solid #2e2e32',
          fontSize: '12px',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontWeight: 600, letterSpacing: '0.04em' }}>
            TERMINAL
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '2px 8px',
              borderRadius: '999px',
              fontSize: '11px',
              backgroundColor: connected
                ? 'rgba(34, 197, 94, 0.15)'
                : 'rgba(239, 68, 68, 0.15)',
              color: connected ? '#4ade80' : '#f87171',
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: connected ? '#4ade80' : '#f87171',
              }}
            />
            {connected ? 'Connected' : 'Offline'}
          </span>

          {isRunning && (
            <span
              style={{
                padding: '2px 8px',
                borderRadius: '999px',
                fontSize: '11px',
                backgroundColor: 'rgba(245, 158, 11, 0.16)',
                color: '#fbbf24',
                fontWeight: 500,
              }}
            >
              Running...
            </span>
          )}

          {/* Runtime Switcher */}
          <div
            style={{
              display: 'inline-flex',
              backgroundColor: '#141416',
              borderRadius: '4px',
              padding: '2px',
              border: '1px solid #2e2e32',
            }}
          >
            {['wasm', 'docker'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleModeSwitch(mode)}
                style={{
                  border: 'none',
                  borderRadius: '3px',
                  padding: '2px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  backgroundColor:
                    runtimeMode === mode ? '#0284c7' : 'transparent',
                  color: runtimeMode === mode ? '#ffffff' : '#a1a1aa',
                }}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Telemetry & Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ color: '#a1a1aa' }}>
            RAM: {stats.memMB}/{stats.memLimitMB} MB
          </span>
          <span style={{ color: '#a1a1aa' }}>CPU: {stats.cpu}%</span>
          {stats.execTimeMs !== null && (
            <span style={{ color: '#38bdf8' }}>Exec: {stats.execTimeMs} ms</span>
          )}
          <span style={{ color: '#a1a1aa' }}>
            Ping: {latencyMs !== null ? `${latencyMs} ms` : '--'}
          </span>
          <button
            type="button"
            onClick={handleClear}
            style={{
              backgroundColor: '#27272a',
              color: '#e4e4e7',
              border: '1px solid #3f3f46',
              borderRadius: '4px',
              padding: '2px 8px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {/* xterm.js Mount Area */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          width: '100%',
          padding: '6px 8px',
          overflow: 'hidden',
        }}
      />
    </div>
  );
}