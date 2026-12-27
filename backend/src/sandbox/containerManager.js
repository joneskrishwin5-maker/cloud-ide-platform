const crypto = require('crypto');
const { Writable } = require('stream');
const { StringDecoder } = require('string_decoder');
const Docker = require('dockerode');

const SANDBOX_IMAGE = process.env.SANDBOX_IMAGE || 'cloud-ide-sandbox';
const SANDBOX_USER = 'sandbox';
const SANDBOX_WORKDIR = '/workspace';
const SANDBOX_LABEL_KEY = 'cloud-ide.sandbox';
const SANDBOX_LABEL_VALUE = 'true';

const MEMORY_LIMIT_BYTES = 256 * 1024 * 1024; // 256 MB
const NANO_CPUS = 500000000; // 0.5 CPU
const PIDS_LIMIT = 64;
const EXEC_TIMEOUT_MS = 10000; // 10 seconds
const TIMEOUT_EXIT_CODE = 124;
const STOP_EXIT_CODE = 130;
const TELEMETRY_POLL_INTERVAL_MS = 1000;

const parsedConcurrency = Number.parseInt(
  process.env.SANDBOX_QUEUE_CONCURRENCY || '2',
  10
);
const DEFAULT_CONCURRENCY =
  Number.isFinite(parsedConcurrency) && parsedConcurrency > 0
    ? parsedConcurrency
    : 2;

const docker = new Docker();

/** @type {Map<string, SandboxContainerEntry>} */
const activeContainers = new Map();

/** @type {Map<string, ActiveExecutionRecord>} */
const activeExecutions = new Map();

/**
 * @typedef {Object} ActiveExecutionRecord
 * @property {string} roomId
 * @property {string} executionRoomId
 * @property {NodeJS.ReadableStream | null} stream
 * @property {() => { roomId: string, executionRoomId: string, stopped: boolean }} cancel
 * @property {Promise<void> | null} done
 */

/**
 * @typedef {Object} SandboxContainerEntry
 * @property {string} roomId
 * @property {string} containerId
 * @property {string} containerName
 * @property {string} image
 * @property {import('dockerode').Container} container
 * @property {string} createdAt
 */

/**
 * FIFO operation queue with configurable global concurrency and per-room
 * serialization so concurrent start/delete calls for the same room never race.
 */
class FifoOperationQueue {
  /**
   * @param {number} [concurrency=2]
   */
  constructor(concurrency = DEFAULT_CONCURRENCY) {
    this.concurrency =
      Number.isInteger(concurrency) && concurrency > 0 ? concurrency : 1;
    /** @type {Array<{roomId: string, task: Function, resolve: Function, reject: Function}>} */
    this.queue = [];
    this.activeCount = 0;
    /** @type {Set<string>} */
    this.activeRooms = new Set();
  }

  /**
   * Enqueues an async operation for a specific room in FIFO order.
   *
   * @template T
   * @param {string} roomId
   * @param {() => Promise<T>} task
   * @returns {Promise<T>}
   */
  enqueue(roomId, task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ roomId, task, resolve, reject });
      this._processNext();
    });
  }

  /**
   * Dispatches eligible queued tasks while respecting global concurrency and
   * ensuring at most one in-flight operation per roomId.
   *
   * @private
   */
  _processNext() {
    while (this.activeCount < this.concurrency) {
      const nextIndex = this.queue.findIndex(
        (item) => !this.activeRooms.has(item.roomId)
      );
      if (nextIndex === -1) {
        break;
      }

      const [item] = this.queue.splice(nextIndex, 1);
      this.activeCount += 1;
      this.activeRooms.add(item.roomId);

      Promise.resolve()
        .then(() => item.task())
        .then(
          (result) => item.resolve(result),
          (err) => item.reject(err)
        )
        .finally(() => {
          this.activeCount -= 1;
          this.activeRooms.delete(item.roomId);
          this._processNext();
        });
    }
  }

  /**
   * Returns a snapshot of current queue metrics.
   *
   * @returns {{ pending: number, active: number, concurrency: number, activeRooms: string[] }}
   */
  getStatus() {
    return {
      pending: this.queue.length,
      active: this.activeCount,
      concurrency: this.concurrency,
      activeRooms: Array.from(this.activeRooms),
    };
  }

  /**
   * Lists all room IDs currently queued or actively executing.
   *
   * @returns {string[]}
   */
  getTrackedRoomIds() {
    const rooms = new Set(this.activeRooms);
    for (const item of this.queue) {
      rooms.add(item.roomId);
    }
    return Array.from(rooms);
  }
}

const operationQueue = new FifoOperationQueue(DEFAULT_CONCURRENCY);

/**
 * Validates that a roomId is a non-empty string.
 *
 * @param {string} roomId
 */
function assertValidRoomId(roomId) {
  if (typeof roomId !== 'string' || roomId.trim().length === 0) {
    throw new Error('Invalid roomId: expected a non-empty string');
  }
}

/**
 * Converts a roomId into a Docker-safe container name.
 *
 * @param {string} roomId
 * @returns {string}
 */
function buildContainerName(roomId) {
  const sanitized = roomId.replace(/[^a-zA-Z0-9_.-]/g, '_');
  return `sandbox-${sanitized}`.slice(0, 64);
}

/**
 * Checks whether an error represents a Docker 404 (not found) response.
 *
 * @param {unknown} err
 * @returns {boolean}
 */
function isNotFoundError(err) {
  return Boolean(
    err &&
    typeof err === 'object' &&
    (err.statusCode === 404 || err.status === 404)
  );
}

/**
 * Removes a container safely, ignoring 404 errors if it is already gone.
 *
 * @param {import('dockerode').Container} container
 * @returns {Promise<boolean>} True if removed, false if it was already absent.
 */
async function safeForceRemove(container) {
  try {
    await container.remove({ force: true });
    return true;
  } catch (err) {
    if (isNotFoundError(err)) {
      return false;
    }
    throw err;
  }
}

/**
 * Creates a hardened sandbox container with resource, network, and privilege limits.
 * If an orphaned container with the same name exists (409), it is cleaned up first.
 *
 * @param {string} roomId
 * @param {string} containerName
 * @returns {Promise<import('dockerode').Container>}
 */
async function createHardenedContainer(roomId, containerName) {
  const createOptions = {
    Image: SANDBOX_IMAGE,
    name: containerName,
    User: SANDBOX_USER,
    Tty: true,
    OpenStdin: true,
    WorkingDir: SANDBOX_WORKDIR,
    Labels: {
      [SANDBOX_LABEL_KEY]: SANDBOX_LABEL_VALUE,
      'cloud-ide.roomId': roomId,
    },
    HostConfig: {
      Memory: MEMORY_LIMIT_BYTES,
      MemorySwap: MEMORY_LIMIT_BYTES,
      NanoCpus: NANO_CPUS,
      PidsLimit: PIDS_LIMIT,
      NetworkMode: 'none',
      CapDrop: ['ALL'],
      SecurityOpt: ['no-new-privileges:true'],
    },
  };

  try {
    return await docker.createContainer(createOptions);
  } catch (err) {
    if (err && (err.statusCode === 409 || err.status === 409)) {
      await safeForceRemove(docker.getContainer(containerName));
      return docker.createContainer(createOptions);
    }
    throw err;
  }
}

/**
 * Ensures a running sandbox container exists for the given roomId.
 * Reuses an active running container if present; otherwise creates and starts one.
 *
 * @param {string} roomId
 * @returns {Promise<SandboxContainerEntry>}
 */
async function startContainerInternal(roomId) {
  const existing = activeContainers.get(roomId);
  if (existing) {
    try {
      const info = await existing.container.inspect();
      if (info && info.State && info.State.Running) {
        return existing;
      }
      await safeForceRemove(existing.container);
    } catch (err) {
      if (!isNotFoundError(err)) {
        throw new Error(
          `Failed to inspect existing container for room "${roomId}": ${err.message}`
        );
      }
    }
    activeContainers.delete(roomId);
  }

  const containerName = buildContainerName(roomId);
  let container;

  try {
    container = await createHardenedContainer(roomId, containerName);
    await container.start();
  } catch (err) {
    if (container) {
      await safeForceRemove(container).catch(() => { });
    }
    const wrapped = new Error(
      `Failed to start sandbox container for room "${roomId}": ${err.message}`
    );
    wrapped.code = err.code;
    wrapped.statusCode = err.statusCode;
    wrapped.cause = err;
    throw wrapped;
  }

  const entry = {
    roomId,
    containerId: container.id,
    containerName,
    image: SANDBOX_IMAGE,
    container,
    createdAt: new Date().toISOString(),
  };

  activeContainers.set(roomId, entry);
  return entry;
}

/**
 * Stops and force-removes the tracked sandbox container for a room.
 *
 * @param {string} roomId
 * @returns {Promise<{ roomId: string, containerId: string | null, removed: boolean }>}
 */
async function deleteContainerInternal(roomId) {
  const existing = activeContainers.get(roomId);
  if (!existing) {
    return { roomId, containerId: null, removed: false };
  }

  try {
    const removed = await safeForceRemove(existing.container);
    return {
      roomId,
      containerId: existing.containerId,
      removed,
    };
  } catch (err) {
    throw new Error(
      `Failed to delete sandbox container for room "${roomId}": ${err.message}`
    );
  } finally {
    activeContainers.delete(roomId);
  }
}

/**
 * Queues starting (or reusing) an isolated sandbox container for the given room.
 *
 * @param {string} roomId
 * @returns {Promise<SandboxContainerEntry>}
 */
function startContainer(roomId) {
  assertValidRoomId(roomId);
  return operationQueue.enqueue(roomId, () => startContainerInternal(roomId));
}

/**
 * Queues stopping and removing the sandbox container associated with the given room.
 * Ignores 404 errors if the container was already removed externally.
 *
 * @param {string} roomId
 * @returns {Promise<{ roomId: string, containerId: string | null, removed: boolean }>}
 */
function deleteContainer(roomId) {
  assertValidRoomId(roomId);
  return operationQueue.enqueue(roomId, () => deleteContainerInternal(roomId));
}

/**
 * Returns the tracked sandbox container entry for a room, or null if none is tracked.
 *
 * @param {string} roomId
 * @returns {SandboxContainerEntry | null}
 */
function getContainer(roomId) {
  if (typeof roomId !== 'string' || roomId.trim().length === 0) {
    return null;
  }
  return activeContainers.get(roomId) || null;
}

/**
 * Lists metadata for all currently tracked sandbox containers.
 *
 * @returns {Array<{ roomId: string, containerId: string, containerName: string, image: string, createdAt: string }>}
 */
function listContainers() {
  return Array.from(activeContainers.values()).map(
    ({ roomId, containerId, containerName, image, createdAt }) => ({
      roomId,
      containerId,
      containerName,
      image,
      createdAt,
    })
  );
}

/**
 * Returns the current status of the sandbox operation queue.
 *
 * @returns {{ pending: number, active: number, concurrency: number, activeRooms: string[] }}
 */
function getQueueStatus() {
  return operationQueue.getStatus();
}

/**
 * Queues removal of all active and queued sandbox containers (e.g., on server shutdown).
 *
 * @returns {Promise<{ total: number, removed: number, failed: Array<{ roomId: string, error: string }> }>}
 */
async function cleanupAll() {
  const roomIds = Array.from(
    new Set([
      ...activeContainers.keys(),
      ...operationQueue.getTrackedRoomIds(),
    ])
  );

  if (roomIds.length === 0) {
    return { total: 0, removed: 0, failed: [] };
  }

  const results = await Promise.allSettled(
    roomIds.map((roomId) => deleteContainer(roomId))
  );

  let removed = 0;
  const failed = [];

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      if (result.value && result.value.removed) {
        removed += 1;
      }
    } else {
      const roomId = roomIds[index];
      const message =
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
      failed.push({ roomId, error: message });
      console.error(
        `[containerManager] Cleanup failed for room "${roomId}": ${message}`
      );
    }
  });

  return {
    total: roomIds.length,
    removed,
    failed,
  };
}

/**
 * Builds the in-container shell command for a supported language using base64
 * encoding so quotes, `$`, newlines, and special characters cannot break escaping.
 *
 * @param {string} language
 * @param {string} code
 * @returns {{ language: string, command: string } | null}
 */
function buildExecutionSpec(language, code) {
  const normalized =
    typeof language === 'string' ? language.trim().toLowerCase() : '';
  const sourceCode = typeof code === 'string' ? code : String(code ?? '');
  const encoded = Buffer.from(sourceCode, 'utf8').toString('base64');

  if (normalized === 'python' || normalized === 'python3' || normalized === 'py') {
    return {
      language: 'python',
      command: `mkdir -p /tmp/exec && printf '%s' '${encoded}' | base64 -d > /tmp/exec/main.py && exec python3 -u /tmp/exec/main.py`,
    };
  }

  if (
    normalized === 'javascript' ||
    normalized === 'js' ||
    normalized === 'node' ||
    normalized === 'nodejs'
  ) {
    return {
      language: 'javascript',
      command: `mkdir -p /tmp/exec && printf '%s' '${encoded}' | base64 -d > /tmp/exec/main.js && exec node /tmp/exec/main.js`,
    };
  }

  if (normalized === 'cpp' || normalized === 'c++') {
    return {
      language: 'cpp',
      command: `mkdir -p /tmp/exec && printf '%s' '${encoded}' | base64 -d > /tmp/exec/main.cpp && g++ -O2 /tmp/exec/main.cpp -o /tmp/exec/main && exec /tmp/exec/main`,
    };
  }

  return null;
}

/**
 * Extracts RAM (MB), CPU (%), and elapsed execution time from a Docker stats snapshot.
 * Guards against missing fields and division by zero.
 *
 * @param {object} stats
 * @param {number} startedAt
 * @returns {{ ramMb: number, cpuPercent: number, execTimeMs: number }}
 */
function parseContainerStats(stats, startedAt) {
  const execTimeMs = Math.max(0, Date.now() - startedAt);
  if (!stats || typeof stats !== 'object') {
    return { ramMb: 0, cpuPercent: 0, execTimeMs };
  }

  const memStats = stats.memory_stats || {};
  const usage = typeof memStats.usage === 'number' ? memStats.usage : 0;
  const memDetails = memStats.stats || {};
  const cache =
    typeof memDetails.inactive_file === 'number'
      ? memDetails.inactive_file
      : typeof memDetails.cache === 'number'
        ? memDetails.cache
        : 0;
  const actualMemBytes = Math.max(0, usage - cache);
  const ramMb = Number((actualMemBytes / (1024 * 1024)).toFixed(2));

  const cpuStats = stats.cpu_stats || {};
  const preCpuStats = stats.precpu_stats || {};
  const cpuTotal =
    cpuStats.cpu_usage && typeof cpuStats.cpu_usage.total_usage === 'number'
      ? cpuStats.cpu_usage.total_usage
      : 0;
  const preCpuTotal =
    preCpuStats.cpu_usage &&
      typeof preCpuStats.cpu_usage.total_usage === 'number'
      ? preCpuStats.cpu_usage.total_usage
      : 0;
  const systemCpu =
    typeof cpuStats.system_cpu_usage === 'number'
      ? cpuStats.system_cpu_usage
      : 0;
  const preSystemCpu =
    typeof preCpuStats.system_cpu_usage === 'number'
      ? preCpuStats.system_cpu_usage
      : 0;

  const cpuDelta = cpuTotal - preCpuTotal;
  const systemDelta = systemCpu - preSystemCpu;
  const onlineCpus =
    typeof cpuStats.online_cpus === 'number' && cpuStats.online_cpus > 0
      ? cpuStats.online_cpus
      : cpuStats.cpu_usage && Array.isArray(cpuStats.cpu_usage.percpu_usage)
        ? cpuStats.cpu_usage.percpu_usage.length
        : 1;

  let cpuPercent = 0;
  if (cpuDelta > 0 && systemDelta > 0 && onlineCpus > 0) {
    cpuPercent = Number(
      ((cpuDelta / systemDelta) * onlineCpus * 100).toFixed(2)
    );
  }

  return { ramMb, cpuPercent, execTimeMs };
}

/**
 * Samples a single non-streaming stats snapshot from the container.
 * Returns null if stats cannot be collected (e.g., container already stopped).
 *
 * @param {import('dockerode').Container} container
 * @param {number} startedAt
 * @returns {Promise<{ ramMb: number, cpuPercent: number, execTimeMs: number } | null>}
 */
async function sampleContainerStats(container, startedAt) {
  try {
    const stats = await container.stats({ stream: false });
    return parseContainerStats(stats, startedAt);
  } catch {
    return null;
  }
}

/**
 * Checks whether an error indicates the Docker daemon is stopped or unreachable.
 *
 * @param {unknown} err
 * @returns {boolean}
 */
function isDaemonUnavailableError(err) {
  const code = err && typeof err === 'object' ? err.code : undefined;
  const message =
    err instanceof Error ? err.message : String(err || '');

  return Boolean(
    code === 'ENOENT' ||
      code === 'ECONNREFUSED' ||
      code === 'EACCES' ||
      /ENOENT|ECONNREFUSED|EACCES|docker_engine|docker\.sock/i.test(message)
  );
}

/**
 * Formats Docker daemon/image errors into clear user-facing terminal messages.
 *
 * @param {unknown} err
 * @returns {string}
 */
function formatSandboxError(err) {
  const statusCode =
    err && typeof err === 'object' ? err.statusCode : undefined;
  const message =
    err instanceof Error ? err.message : String(err || 'Unknown Docker error');

  if (isDaemonUnavailableError(err)) {
    return `Docker sandbox unavailable: Docker daemon is not running or unreachable (${message}).`;
  }

  if (statusCode === 404 || /no such image/i.test(message)) {
    return `Docker sandbox image "${SANDBOX_IMAGE}" not found. Build it with "docker build -f docker/Dockerfile.sandbox -t ${SANDBOX_IMAGE} docker".`;
  }

  return `Sandbox execution error: ${message}`;
}

/**
 * Executes source code inside an isolated, resource-limited Docker sandbox container
 * and streams stdout, stderr, telemetry, and exit status via callbacks.
 *
 * @param {Object} options
 * @param {string} options.language - Language identifier ('python', 'javascript', 'cpp', etc.).
 * @param {string} [options.code=''] - Source code to execute.
 * @param {string} [options.roomId] - Optional room/execution ID; generates a unique per-run ID if omitted.
 * @param {(chunk: string) => void} [options.onStdout] - Callback for UTF-8 stdout chunks.
 * @param {(chunk: string) => void} [options.onStderr] - Callback for UTF-8 stderr chunks.
 * @param {(telemetry: { ramMb: number, cpuPercent: number, execTimeMs: number }) => void} [options.onTelemetry] - Callback for resource telemetry.
 * @param {(exitCode: number) => void} [options.onExit] - Callback invoked exactly once when execution ends.
 * @returns {Promise<{ exitCode: number, timedOut: boolean, execTimeMs: number }>}
 */
async function executeCode(options = {}) {
  const {
    language,
    code = '',
    roomId,
    onStdout,
    onStderr,
    onTelemetry,
    onExit,
  } = options || {};

  const emitStdout = typeof onStdout === 'function' ? onStdout : () => { };
  const emitStderr = typeof onStderr === 'function' ? onStderr : () => { };
  const emitTelemetry =
    typeof onTelemetry === 'function' ? onTelemetry : () => { };
  const rawOnExit = typeof onExit === 'function' ? onExit : () => { };

  let exitCalled = false;
  const emitExitOnce = (codeToEmit) => {
    if (exitCalled) return;
    exitCalled = true;
    rawOnExit(codeToEmit);
  };

  const startedAt = Date.now();
  const spec = buildExecutionSpec(language, code);

  if (!spec) {
    const execTimeMs = Date.now() - startedAt;
    emitStderr(
      `Unsupported language "${language ?? ''}". Supported languages: python, javascript, cpp.\r\n`
    );
    emitTelemetry({ ramMb: 0, cpuPercent: 0, execTimeMs });
    emitExitOnce(1);
    return { exitCode: 1, timedOut: false, execTimeMs };
  }

  const normalizedRoomId =
    typeof roomId === 'string' && roomId.trim().length > 0
      ? roomId.trim()
      : null;

  const executionRoomId = `exec-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

  let containerStarted = false;
  let timedOut = false;
  let stopped = false;
  let exitCode = 1;
  let telemetryEmitted = false;
  let timeoutTimer = null;
  let statsInterval = null;
  let statsInFlight = false;
  let finishStream = null;
  let resolveDone = null;

  const stopTimers = () => {
    if (timeoutTimer) {
      clearTimeout(timeoutTimer);
      timeoutTimer = null;
    }
    if (statsInterval) {
      clearInterval(statsInterval);
      statsInterval = null;
    }
  };

  /** @type {ActiveExecutionRecord | null} */
  let executionRecord = null;
  if (normalizedRoomId) {
    executionRecord = {
      roomId: normalizedRoomId,
      executionRoomId,
      stream: null,
      done: new Promise((resolve) => {
        resolveDone = resolve;
      }),
      cancel() {
        if (stopped || timedOut) {
          return {
            roomId: normalizedRoomId,
            executionRoomId,
            stopped: false,
          };
        }
        stopped = true;
        stopTimers();
        emitStderr('\r\nExecution stopped by user.\r\n');
        if (
          executionRecord &&
          executionRecord.stream &&
          typeof executionRecord.stream.destroy === 'function'
        ) {
          executionRecord.stream.destroy();
        }
        if (typeof finishStream === 'function') {
          finishStream();
        }
        return {
          roomId: normalizedRoomId,
          executionRoomId,
          stopped: true,
        };
      },
    };
    activeExecutions.set(normalizedRoomId, executionRecord);
  }

  try {
    const entry = await startContainer(executionRoomId);
    containerStarted = true;

    if (stopped) {
      const stopSnapshot = await sampleContainerStats(
        entry.container,
        startedAt
      );
      telemetryEmitted = true;
      emitTelemetry(
        stopSnapshot || {
          ramMb: 0,
          cpuPercent: 0,
          execTimeMs: Math.max(0, Date.now() - startedAt),
        }
      );
      exitCode = STOP_EXIT_CODE;
    } else {
      statsInterval = setInterval(async () => {
        if (statsInFlight || timedOut || stopped) return;
        statsInFlight = true;
        try {
          const snapshot = await sampleContainerStats(
            entry.container,
            startedAt
          );
          if (snapshot && !timedOut && !stopped) {
            telemetryEmitted = true;
            emitTelemetry(snapshot);
          }
        } finally {
          statsInFlight = false;
        }
      }, TELEMETRY_POLL_INTERVAL_MS);

      const exec = await entry.container.exec({
        Cmd: ['/bin/sh', '-c', spec.command],
        AttachStdout: true,
        AttachStderr: true,
        Tty: false,
      });

      const stream = await exec.start({ Detach: false, Tty: false });
      if (executionRecord) {
        executionRecord.stream = stream;
      }

      if (stopped) {
        if (typeof stream.destroy === 'function') {
          stream.destroy();
        }
        const stopSnapshot = await sampleContainerStats(
          entry.container,
          startedAt
        );
        telemetryEmitted = true;
        emitTelemetry(
          stopSnapshot || {
            ramMb: 0,
            cpuPercent: 0,
            execTimeMs: Math.max(0, Date.now() - startedAt),
          }
        );
        exitCode = STOP_EXIT_CODE;
      } else {
        const stdoutDecoder = new StringDecoder('utf8');
        const stderrDecoder = new StringDecoder('utf8');

        const stdoutStream = new Writable({
          write(chunk, _encoding, callback) {
            const text = stdoutDecoder.write(chunk);
            if (text) emitStdout(text);
            callback();
          },
        });

        const stderrStream = new Writable({
          write(chunk, _encoding, callback) {
            const text = stderrDecoder.write(chunk);
            if (text) emitStderr(text);
            callback();
          },
        });

        const flushDecoders = () => {
          const remOut = stdoutDecoder.end();
          if (remOut) emitStdout(remOut);
          const remErr = stderrDecoder.end();
          if (remErr) emitStderr(remErr);
        };

        docker.modem.demuxStream(stream, stdoutStream, stderrStream);

        await new Promise((resolve, reject) => {
          let settled = false;

          const finish = (err) => {
            if (settled) return;
            settled = true;
            stopTimers();
            flushDecoders();
            if (err && !timedOut && !stopped) {
              reject(err);
            } else {
              resolve();
            }
          };

          finishStream = finish;

          timeoutTimer = setTimeout(() => {
            if (stopped) {
              finish();
              return;
            }
            timedOut = true;
            stopTimers();
            emitStderr(
              `\r\nExecution timed out after ${EXEC_TIMEOUT_MS / 1000} seconds.\r\n`
            );
            if (typeof stream.destroy === 'function') {
              stream.destroy();
            }
            finish();
          }, EXEC_TIMEOUT_MS);

          stream.once('end', () => finish());
          stream.once('close', () => finish());
          stream.once('error', (streamErr) => finish(streamErr));
        });

        stopTimers();

        const finalSnapshot = await sampleContainerStats(
          entry.container,
          startedAt
        );
        if (finalSnapshot) {
          telemetryEmitted = true;
          emitTelemetry(finalSnapshot);
        } else if (timedOut || stopped || !telemetryEmitted) {
          telemetryEmitted = true;
          emitTelemetry({
            ramMb: 0,
            cpuPercent: 0,
            execTimeMs: Math.max(0, Date.now() - startedAt),
          });
        }

        if (stopped) {
          exitCode = STOP_EXIT_CODE;
        } else if (timedOut) {
          exitCode = TIMEOUT_EXIT_CODE;
        } else {
          const inspectData = await exec.inspect().catch(() => null);
          exitCode =
            inspectData && typeof inspectData.ExitCode === 'number'
              ? inspectData.ExitCode
              : 1;
        }
      }
    }
  } catch (err) {
    stopTimers();
    if (stopped) {
      exitCode = STOP_EXIT_CODE;
    } else {
      exitCode = 1;
      emitStderr(`${formatSandboxError(err)}\r\n`);
    }
    if (!telemetryEmitted) {
      telemetryEmitted = true;
      emitTelemetry({
        ramMb: 0,
        cpuPercent: 0,
        execTimeMs: Math.max(0, Date.now() - startedAt),
      });
    }
  } finally {
    stopTimers();
    if (containerStarted) {
      await deleteContainer(executionRoomId).catch((cleanupErr) => {
        console.error(
          `[containerManager] Cleanup failed for "${executionRoomId}": ${cleanupErr.message}`
        );
      });
    }
    if (
      normalizedRoomId &&
      executionRecord &&
      activeExecutions.get(normalizedRoomId) === executionRecord
    ) {
      activeExecutions.delete(normalizedRoomId);
    }
    emitExitOnce(exitCode);
    if (typeof resolveDone === 'function') {
      resolveDone();
    }
  }

  return {
    exitCode,
    timedOut,
    execTimeMs: Math.max(0, Date.now() - startedAt),
  };
}

/**
 * Stops/cancels the currently active code execution for the given roomId.
 * Returns { roomId, stopped: false } without throwing if none is active.
 *
 * @param {string} roomId
 * @returns {Promise<{ roomId: string | undefined, stopped: boolean, executionRoomId?: string }>}
 */
async function stopExecution(roomId) {
  if (typeof roomId !== 'string' || roomId.trim().length === 0) {
    return { roomId, stopped: false };
  }

  const normalizedRoomId = roomId.trim();
  const record = activeExecutions.get(normalizedRoomId);
  if (!record) {
    return { roomId: normalizedRoomId, stopped: false };
  }

  const cancelResult = record.cancel();
  if (record.done) {
    await record.done.catch(() => { });
  }

  return cancelResult;
}

/**
 * Finds and force-removes leftover sandbox containers labeled `cloud-ide.sandbox=true`
 * (e.g., from a previous server crash or restart). Skips containers currently tracked
 * in `activeContainers` and safely ignores Docker-off errors so startup never crashes.
 *
 * @returns {Promise<{ found: number, removed: number, failed: Array<{ containerId: string, error: string }>, skipped: boolean, error?: string }>}
 */
async function cleanupOrphanedContainers() {
  let containers;
  try {
    containers = await docker.listContainers({
      all: true,
      filters: {
        label: [`${SANDBOX_LABEL_KEY}=${SANDBOX_LABEL_VALUE}`],
      },
    });
  } catch (err) {
    const message = formatSandboxError(err);
    console.warn(`[containerManager] Skipping orphan container cleanup: ${message}`);
    return {
      found: 0,
      removed: 0,
      failed: [],
      skipped: true,
      error: message,
    };
  }

  const trackedIds = new Set(
    Array.from(activeContainers.values()).map((entry) => entry.containerId)
  );
  const orphans = (Array.isArray(containers) ? containers : []).filter(
    (info) => info && info.Id && !trackedIds.has(info.Id)
  );

  let removed = 0;
  const failed = [];

  for (const info of orphans) {
    try {
      const didRemove = await safeForceRemove(docker.getContainer(info.Id));
      if (didRemove) {
        removed += 1;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      failed.push({ containerId: info.Id, error: message });
      console.error(
        `[containerManager] Failed to remove orphan container "${info.Id}": ${message}`
      );
    }
  }

  if (removed > 0) {
    console.log(
      `[containerManager] Cleaned up ${removed} orphaned sandbox container(s)`
    );
  }

  return {
    found: orphans.length,
    removed,
    failed,
    skipped: false,
  };
}

const cancelExecution = stopExecution;

module.exports = {
  docker,
  SANDBOX_IMAGE,
  startContainer,
  deleteContainer,
  getContainer,
  listContainers,
  getQueueStatus,
  cleanupAll,
  cleanupOrphanedContainers,
  executeCode,
  stopExecution,
  cancelExecution,
};
