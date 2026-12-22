const PYODIDE_VERSION = '314.0.8';
const PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const DEFAULT_TIMEOUT_MS = 10000;

const JS_WORKER_SOURCE = `
function formatArg(arg) {
  if (typeof arg === 'string') return arg;
  if (arg === undefined) return 'undefined';
  if (arg === null) return 'null';
  if (arg instanceof Error) return arg.stack || arg.message || String(arg);
  if (typeof arg === 'object') {
    try {
      return JSON.stringify(arg, null, 2);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

const emit = (type, args) => {
  self.postMessage({ type, data: args.map(formatArg).join(' ') + '\\n' });
};

self.console = {
  log: (...args) => emit('stdout', args),
  info: (...args) => emit('stdout', args),
  warn: (...args) => emit('stderr', args),
  error: (...args) => emit('stderr', args),
};

self.onmessage = async (event) => {
  const { code } = event.data || {};
  self.postMessage({ type: 'exec-start' });
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const fn = new AsyncFunction(code || '');
    await fn();
    self.postMessage({ type: 'done', exitCode: 0 });
  } catch (err) {
    const msg = err && (err.stack || err.message) ? (err.stack || err.message) : String(err);
    self.postMessage({ type: 'stderr', data: msg + '\\n' });
    self.postMessage({ type: 'done', exitCode: 1 });
  }
};
`;

const PY_WORKER_SOURCE = `
import { loadPyodide } from '${PYODIDE_INDEX_URL}pyodide.mjs';

let pyodide = null;
let loadPromise = null;

async function ensurePyodide() {
  if (pyodide) return pyodide;
  if (!loadPromise) {
    loadPromise = loadPyodide({ indexURL: '${PYODIDE_INDEX_URL}' })
      .then((instance) => {
        pyodide = instance;
        return instance;
      })
      .catch((err) => {
        loadPromise = null;
        throw err;
      });
  }
  return loadPromise;
}

self.onmessage = async (event) => {
  const { code, runId } = event.data || {};
  try {
    if (!pyodide) {
      self.postMessage({ type: 'loading', runId });
      await ensurePyodide();
    }

    pyodide.setStdout({
      batched: (msg) => self.postMessage({ type: 'stdout', runId, data: msg + '\\n' }),
    });
    pyodide.setStderr({
      batched: (msg) => self.postMessage({ type: 'stderr', runId, data: msg + '\\n' }),
    });

    self.postMessage({ type: 'exec-start', runId });
    await pyodide.runPythonAsync(code || '');
    self.postMessage({ type: 'done', runId, exitCode: 0 });
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    self.postMessage({ type: 'stderr', runId, data: msg + '\\n' });
    self.postMessage({ type: 'done', runId, exitCode: 1 });
  }
};
`;

let pyWorker = null;
let pyWorkerUrl = null;
let pyRunCounter = 0;
let activeWasmCancel = null;

function registerActiveWasmCancel(cancelFn) {
  activeWasmCancel = cancelFn;
  return () => {
    if (activeWasmCancel === cancelFn) {
      activeWasmCancel = null;
    }
  };
}

export function stopWasmExecution(reason = '[WASM Stopped] Execution stopped by user.\n') {
  if (!activeWasmCancel) return false;
  const cancelFn = activeWasmCancel;
  activeWasmCancel = null;
  cancelFn(reason);
  return true;
}

function resetPythonWorker() {
  if (pyWorker) {
    pyWorker.terminate();
    pyWorker = null;
  }
  if (pyWorkerUrl) {
    URL.revokeObjectURL(pyWorkerUrl);
    pyWorkerUrl = null;
  }
}

function getPythonWorker() {
  if (!pyWorker) {
    const blob = new Blob([PY_WORKER_SOURCE], { type: 'application/javascript' });
    pyWorkerUrl = URL.createObjectURL(blob);
    pyWorker = new Worker(pyWorkerUrl, { type: 'module' });
  }
  return pyWorker;
}

function normalizeLanguage(language = '', filename = '') {
  const lang = String(language).toLowerCase().trim();
  const name = String(filename).toLowerCase().trim();
  if (lang === 'js' || lang === 'javascript' || name.endsWith('.js')) return 'javascript';
  if (lang === 'py' || lang === 'python' || name.endsWith('.py')) return 'python';
  if (lang === 'cpp' || lang === 'c++' || lang === 'cc' || name.endsWith('.cpp')) return 'cpp';
  return lang || 'unknown';
}

function runJavaScriptInWorker({ code, timeoutMs, onStdout, onStderr, onTelemetry, onExit }) {
  return new Promise((resolve) => {
    const blob = new Blob([JS_WORKER_SOURCE], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);

    let stdout = '';
    let stderr = '';
    let startedAt = performance.now();
    let timer = null;
    let settled = false;
    let unregisterCancel = () => {};

    const finish = (exitCode) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      unregisterCancel();
      const execTimeMs = Math.max(0, Math.round(performance.now() - startedAt));
      worker.terminate();
      URL.revokeObjectURL(url);
      onTelemetry?.({ execTimeMs, ramMB: null, cpuPercent: null, mode: 'wasm' });
      onExit?.(exitCode);
      resolve({ stdout, stderr, exitCode, execTimeMs });
    };

    unregisterCancel = registerActiveWasmCancel((reason) => {
      stderr += reason;
      onStderr?.(reason);
      finish(130);
    });

    const armTimeout = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const msg = `[WASM Timeout] Execution exceeded ${timeoutMs} ms and was terminated.\n`;
        stderr += msg;
        onStderr?.(msg);
        finish(124);
      }, timeoutMs);
    };

    worker.onmessage = (event) => {
      const { type, data, exitCode } = event.data || {};
      if (type === 'exec-start') {
        startedAt = performance.now();
        armTimeout();
      } else if (type === 'stdout') {
        stdout += data;
        onStdout?.(data);
      } else if (type === 'stderr') {
        stderr += data;
        onStderr?.(data);
      } else if (type === 'done') {
        finish(typeof exitCode === 'number' ? exitCode : 0);
      }
    };

    worker.onerror = (err) => {
      const msg = `${err.message || 'Worker runtime error'}\n`;
      stderr += msg;
      onStderr?.(msg);
      finish(1);
    };

    armTimeout();
    worker.postMessage({ code });
  });
}

function runPythonInWorker({ code, timeoutMs, onStdout, onStderr, onTelemetry, onExit }) {
  return new Promise((resolve) => {
    const worker = getPythonWorker();
    const runId = ++pyRunCounter;

    let stdout = '';
    let stderr = '';
    let startedAt = performance.now();
    let timer = null;
    let settled = false;
    let unregisterCancel = () => {};

    const cleanupListeners = () => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
    };

    const finish = (exitCode, killWorker = false) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      unregisterCancel();
      cleanupListeners();
      const execTimeMs = Math.max(0, Math.round(performance.now() - startedAt));
      if (killWorker) resetPythonWorker();
      onTelemetry?.({ execTimeMs, ramMB: null, cpuPercent: null, mode: 'wasm' });
      onExit?.(exitCode);
      resolve({ stdout, stderr, exitCode, execTimeMs });
    };

    unregisterCancel = registerActiveWasmCancel((reason) => {
      stderr += reason;
      onStderr?.(reason);
      finish(130, true);
    });

    const handleMessage = (event) => {
      const { type, data, exitCode, runId: msgRunId } = event.data || {};
      if (msgRunId !== runId) return;

      if (type === 'loading') {
        const msg = `Loading Python runtime (Pyodide ${PYODIDE_VERSION})...\n`;
        stdout += msg;
        onStdout?.(msg);
      } else if (type === 'exec-start') {
        startedAt = performance.now();
        timer = setTimeout(() => {
          const msg = `[WASM Timeout] Execution exceeded ${timeoutMs} ms and was terminated.\n`;
          stderr += msg;
          onStderr?.(msg);
          finish(124, true);
        }, timeoutMs);
      } else if (type === 'stdout') {
        stdout += data;
        onStdout?.(data);
      } else if (type === 'stderr') {
        stderr += data;
        onStderr?.(data);
      } else if (type === 'done') {
        finish(typeof exitCode === 'number' ? exitCode : 0, false);
      }
    };

    const handleError = (err) => {
      const msg = `${err.message || 'Pyodide worker error'}\n`;
      stderr += msg;
      onStderr?.(msg);
      finish(1, true);
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    worker.postMessage({ code, runId });
  });
}

export async function runInWasm({
  language,
  code = '',
  filename = '',
  timeoutMs = DEFAULT_TIMEOUT_MS,
  onStdout,
  onStderr,
  onTelemetry,
  onExit,
} = {}) {
  const normalized = normalizeLanguage(language, filename);

  if (normalized === 'javascript') {
    return runJavaScriptInWorker({ code, timeoutMs, onStdout, onStderr, onTelemetry, onExit });
  }

  if (normalized === 'python') {
    return runPythonInWorker({ code, timeoutMs, onStdout, onStderr, onTelemetry, onExit });
  }

  if (normalized === 'cpp') {
    const msg = 'C++ execution requires DOCKER mode. Switch the terminal toggle from WASM to DOCKER and run again.\n';
    onStderr?.(msg);
    onTelemetry?.({ execTimeMs: 0, ramMB: null, cpuPercent: null, mode: 'wasm' });
    onExit?.(1);
    return { stdout: '', stderr: msg, exitCode: 1, execTimeMs: 0 };
  }

  const msg = `Unsupported language "${language || filename}" in WASM mode. Use DOCKER mode instead.\n`;
  onStderr?.(msg);
  onTelemetry?.({ execTimeMs: 0, ramMB: null, cpuPercent: null, mode: 'wasm' });
  onExit?.(1);
  return { stdout: '', stderr: msg, exitCode: 1, execTimeMs: 0 };
}