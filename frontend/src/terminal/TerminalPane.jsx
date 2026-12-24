import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import socket from '../shared/socket';
import { runInWasm, stopWasmExecution } from '../services/wasmRunner';

const DOCKER_STOP_FALLBACK_MS = 5000;

export default function TerminalPane({
  roomId = 'demo-room',
  username = 'Developer',
  wasmRunRequest = null,
  dockerRunRequest = null,
  stopRequest = null,
  onRuntimeModeChange,
  onExecutionStateChange,
}) {
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const fitAddonRef = useRef(null);
  const onRuntimeModeChangeRef = useRef(onRuntimeModeChange);
  const onExecutionStateChangeRef = useRef(onExecutionStateChange);
  const lastHandledWasmIdRef = useRef(null);
  const lastHandledDockerIdRef = useRef(null);
  const lastHandledStopIdRef = useRef(null);
  const activeWasmRunIdRef = useRef(null);
  const isStoppingRef = useRef(false);
  const dockerStopTimerRef = useRef(null);

  useEffect(() => {
    onRuntimeModeChangeRef.current = onRuntimeModeChange;
  }, [onRuntimeModeChange]);

  useEffect(() => {
    onExecutionStateChangeRef.current = onExecutionStateChange;
  }, [onExecutionStateChange]);

  const [connected, setConnected] = useState(socket.connected);
  const [runtimeMode, setRuntimeMode] = useState('docker');
  const [isRunning, setIsRunning] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [latencyMs, setLatencyMs] = useState(null);
  const [stats, setStats] = useState({
    cpu: '0.0',
    memMB: 0,
    memLimitMB: 256,
    execTimeMs: null,
    mode: 'docker',
  });

  const clearDockerStopTimer = useCallback(() => {
    if (dockerStopTimerRef.current) {
      clearTimeout(dockerStopTimerRef.current);
      dockerStopTimerRef.current = null;
    }
  }, []);

  const updateExecState = useCallback((running, stopping) => {
    isStoppingRef.current = stopping;
    setIsRunning(running);
    setIsStopping(stopping);
    onExecutionStateChangeRef.current?.({
      isRunning: running,
      isStopping: stopping,
    });
  }, []);

  useEffect(() => {
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, monospace",
      theme: {
        background: '#000000',
        foreground: '#f4f4f5',
        cursor: '#38bdf8',
        cursorAccent: '#000000',
        selectionBackground: 'rgba(56, 189, 248, 0.28)',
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
      clearDockerStopTimer();
      if (!activeWasmRunIdRef.current) {
        updateExecState(false, false);
      }
    };

    const handleTerminalOutput = (payload) => {
      const isObj = payload && typeof payload === 'object';
      const text = typeof payload === 'string' ? payload : payload?.data ?? '';
      const stream = isObj ? payload.stream : 'stdout';
      if (!text) return;

      // Preserve isStopping so trailing "Execution stopped by user." keeps the button disabled until exit.
      updateExecState(true, isStoppingRef.current);
      if (stream === 'stderr') {
        term.write(`\x1b[31m${text}\x1b[0m`);
      } else {
        term.write(text);
      }
      term.scrollToBottom();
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
        mode: payload.mode || 'docker',
      }));
    };

    const handleTerminalExit = (payload = {}) => {
      const code = payload?.exitCode ?? 0;
      clearDockerStopTimer();
      updateExecState(false, false);
      if (code === 0) {
        term.writeln('\r\n\x1b[32m[Process exited with code 0]\x1b[0m\r\n');
      } else {
        term.writeln(`\r\n\x1b[31m[Process exited with code ${code}]\x1b[0m\r\n`);
      }
      term.scrollToBottom();
    };

    const handleRunStarted = (payload = {}) => {
      const fileLabel = payload?.filename || payload?.fileName;
      clearDockerStopTimer();
      updateExecState(true, false);
      if (fileLabel) {
        term.writeln(`\x1b[90m[Running ${fileLabel}]\x1b[0m`);
      } else {
        term.writeln('\x1b[90m--- Executing code ---\x1b[0m');
      }
      term.scrollToBottom();
    };

    const handleRuntimeMode = ({ mode } = {}) => {
      if (!mode) return;
      setRuntimeMode(mode);
      onRuntimeModeChangeRef.current?.(mode);
      setStats((prev) => ({
        ...prev,
        mode,
        cpu: mode === 'wasm' ? '--' : prev.mode === 'wasm' ? '0.0' : prev.cpu,
        memMB: mode === 'wasm' ? null : prev.mode === 'wasm' ? 0 : prev.memMB,
      }));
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
        term.scrollToBottom();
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
      clearDockerStopTimer();
      if (activeWasmRunIdRef.current) {
        activeWasmRunIdRef.current = null;
        stopWasmExecution();
      }
      updateExecState(false, false);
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
  }, [roomId, username, clearDockerStopTimer, updateExecState]);

  // Mark Docker execution active immediately on Run (covers silent infinite loops)
  useEffect(() => {
    if (!dockerRunRequest || !termRef.current) return;
    if (lastHandledDockerIdRef.current === dockerRunRequest.id) return;
    lastHandledDockerIdRef.current = dockerRunRequest.id;

    const { filename = 'untitled' } = dockerRunRequest;
    clearDockerStopTimer();
    updateExecState(true, false);
    termRef.current.writeln(`\x1b[90m[Running ${filename}]\x1b[0m`);
    termRef.current.scrollToBottom();
  }, [dockerRunRequest, clearDockerStopTimer, updateExecState]);

  // Stop/Cancel active WASM worker or Docker container execution
  useEffect(() => {
    if (!stopRequest || !termRef.current) return;
    if (lastHandledStopIdRef.current === stopRequest.id) return;
    lastHandledStopIdRef.current = stopRequest.id;

    // Terminate local WASM worker first even if the UI toggle was switched mid-run
    if (activeWasmRunIdRef.current) {
      updateExecState(true, true);
      const stopped = stopWasmExecution();
      if (!stopped) {
        activeWasmRunIdRef.current = null;
        updateExecState(false, false);
      }
      return;
    }

    if (!socket.connected) {
      clearDockerStopTimer();
      updateExecState(false, false);
      termRef.current.writeln(
        '\x1b[90m[offline] backend not connected — cannot stop remote execution\x1b[0m'
      );
      termRef.current.scrollToBottom();
      return;
    }

    updateExecState(true, true);
    termRef.current.writeln('\x1b[90m[Stopping execution...]\x1b[0m');
    termRef.current.scrollToBottom();

    socket.emit('code:stop', {
      roomId,
      filename: stopRequest.filename,
      sender: username,
    });

    clearDockerStopTimer();
    dockerStopTimerRef.current = setTimeout(() => {
      dockerStopTimerRef.current = null;
      if (isStoppingRef.current && !activeWasmRunIdRef.current) {
        updateExecState(false, false);
        termRef.current?.writeln(
          '\x1b[90m[No active server execution remaining]\x1b[0m'
        );
        termRef.current?.scrollToBottom();
      }
    }, DOCKER_STOP_FALLBACK_MS);
  }, [stopRequest, roomId, username, clearDockerStopTimer, updateExecState]);

  // Execute code locally in browser WASM / Web Worker when triggered
  useEffect(() => {
    if (!wasmRunRequest || !termRef.current) return;
    if (lastHandledWasmIdRef.current === wasmRunRequest.id) return;
    lastHandledWasmIdRef.current = wasmRunRequest.id;

    const { id, filename = 'untitled', language, code = '' } = wasmRunRequest;
    activeWasmRunIdRef.current = id;

    clearDockerStopTimer();
    updateExecState(true, false);
    termRef.current.writeln(`\x1b[36m[Running ${filename}]\x1b[0m`);
    termRef.current.scrollToBottom();

    runInWasm({
      language,
      code,
      filename,
      onStdout: (text) => {
        if (activeWasmRunIdRef.current !== id || !termRef.current) return;
        termRef.current.write(text);
        termRef.current.scrollToBottom();
      },
      onStderr: (text) => {
        if (activeWasmRunIdRef.current !== id || !termRef.current) return;
        termRef.current.write(`\x1b[31m${text}\x1b[0m`);
        termRef.current.scrollToBottom();
      },
      onTelemetry: (payload) => {
        if (activeWasmRunIdRef.current !== id) return;
        setStats((prev) => ({
          ...prev,
          mode: 'wasm',
          cpu: '--',
          memMB: null,
          execTimeMs:
            payload?.execTimeMs !== undefined
              ? Math.round(payload.execTimeMs)
              : prev.execTimeMs,
        }));
      },
      onExit: (code) => {
        if (activeWasmRunIdRef.current !== id || !termRef.current) return;
        activeWasmRunIdRef.current = null;
        updateExecState(false, false);
        const exitCode = typeof code === 'number' ? code : 0;
        if (exitCode === 0) {
          termRef.current.writeln('\r\n\x1b[32m[Process exited with code 0]\x1b[0m\r\n');
        } else {
          termRef.current.writeln(`\r\n\x1b[31m[Process exited with code ${exitCode}]\x1b[0m\r\n`);
        }
        termRef.current.scrollToBottom();
      },
    });
  }, [wasmRunRequest, clearDockerStopTimer, updateExecState]);

  const handleModeSwitch = (nextMode) => {
    setRuntimeMode(nextMode);
    onRuntimeModeChangeRef.current?.(nextMode);
    setStats((prev) => ({
      ...prev,
      mode: nextMode,
      cpu: nextMode === 'wasm' ? '--' : '0.0',
      memMB: nextMode === 'wasm' ? null : 0,
      execTimeMs: null,
    }));
    if (socket.connected) {
      socket.emit('runtime:switch', { roomId, mode: nextMode });
    }
  };

  const handleClear = () => {
    clearDockerStopTimer();
    if (activeWasmRunIdRef.current) {
      activeWasmRunIdRef.current = null;
      stopWasmExecution();
    }
    termRef.current?.clear();
    updateExecState(false, false);
    setStats((prev) => ({
      ...prev,
      cpu: prev.mode === 'wasm' ? '--' : '0.0',
      memMB: prev.mode === 'wasm' ? null : 0,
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
        backgroundColor: '#000000',
        color: '#f4f4f5',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Header / Status Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 12px',
          backgroundColor: '#000000',
          borderBottom: '1px solid #27272a',
          fontSize: '12px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontWeight: 600, letterSpacing: '0.04em', color: '#ffffff' }}>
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
                ? 'rgba(34, 197, 94, 0.16)'
                : 'rgba(239, 68, 68, 0.16)',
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
                backgroundColor: isStopping
                  ? 'rgba(239, 68, 68, 0.18)'
                  : 'rgba(245, 158, 11, 0.16)',
                color: isStopping ? '#f87171' : '#fbbf24',
                fontWeight: 500,
              }}
            >
              {isStopping ? 'Stopping...' : 'Running...'}
            </span>
          )}

          {/* Runtime Switcher */}
          <div
            style={{
              display: 'inline-flex',
              backgroundColor: '#000000',
              borderRadius: '4px',
              padding: '2px',
              border: '1px solid #27272a',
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
                  color: runtimeMode === mode ? '#ffffff' : '#d4d4d8',
                }}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Telemetry & Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ color: '#d4d4d8' }}>
            RAM:{' '}
            {stats.mode === 'wasm' || stats.memMB === null
              ? '--'
              : `${stats.memMB}/${stats.memLimitMB} MB`}
          </span>
          <span style={{ color: '#d4d4d8' }}>
            CPU: {stats.mode === 'wasm' ? '--' : `${stats.cpu}%`}
          </span>
          {stats.execTimeMs !== null && (
            <span style={{ color: '#38bdf8' }}>Exec: {stats.execTimeMs} ms</span>
          )}
          <span style={{ color: '#d4d4d8' }}>
            Ping: {latencyMs !== null ? `${latencyMs} ms` : '--'}
          </span>
          <button
            type="button"
            onClick={handleClear}
            style={{
              backgroundColor: '#000000',
              color: '#f4f4f5',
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
          backgroundColor: '#000000',
          padding: '6px 8px',
          overflow: 'hidden',
        }}
      />
    </div>
  );
}