const Docker = require('dockerode');

const SANDBOX_IMAGE = process.env.SANDBOX_IMAGE || 'cloud-ide-sandbox';
const SANDBOX_USER = 'sandbox';
const SANDBOX_WORKDIR = '/workspace';

const MEMORY_LIMIT_BYTES = 256 * 1024 * 1024; // 256 MB
const NANO_CPUS = 500000000; // 0.5 CPU
const PIDS_LIMIT = 64;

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
      'cloud-ide.sandbox': 'true',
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
      await safeForceRemove(container).catch(() => {});
    }
    throw new Error(
      `Failed to start sandbox container for room "${roomId}": ${err.message}`
    );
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

module.exports = {
  docker,
  SANDBOX_IMAGE,
  startContainer,
  deleteContainer,
  getContainer,
  listContainers,
  getQueueStatus,
  cleanupAll,
};
