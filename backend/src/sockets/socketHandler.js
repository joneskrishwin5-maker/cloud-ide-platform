let containerManager = null;
try {
  containerManager = require('../sandbox/containerManager');
} catch (err) {
  console.warn('Sandbox containerManager not loaded yet:', err.message);
}

const roomRuntimeModes = new Map(); // roomId -> 'wasm' | 'docker'
const roomUsers = new Map();        // roomId -> Map(socketId -> username)

function getUsersInRoom(roomId) {
  const users = roomUsers.get(roomId);
  return users
    ? Array.from(users.entries()).map(([id, username]) => ({ id, username }))
    : [];
}

function leaveCurrentRoom(socket, io) {
  const prevRoomId = socket.data.roomId;
  if (!prevRoomId) return;

  socket.leave(prevRoomId);
  if (roomUsers.has(prevRoomId)) {
    roomUsers.get(prevRoomId).delete(socket.id);
    if (roomUsers.get(prevRoomId).size === 0) {
      roomUsers.delete(prevRoomId);
    } else {
      io.to(prevRoomId).emit('room:users', { users: getUsersInRoom(prevRoomId) });
    }
  }
  socket.data.roomId = null;
}

function setupSockets(io) {
  if (
    containerManager &&
    typeof containerManager.cleanupOrphanedContainers === 'function'
  ) {
    Promise.resolve(containerManager.cleanupOrphanedContainers()).catch((err) => {
      console.warn('Orphaned sandbox cleanup failed:', err.message);
    });
  }

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    // 1. Join or switch coding rooms
    socket.on('room:join', ({ roomId, username = 'Anonymous' } = {}) => {
      if (!roomId) return;

      if (socket.data.roomId && socket.data.roomId !== roomId) {
        leaveCurrentRoom(socket, io);
      }

      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.username = username;

      if (!roomUsers.has(roomId)) {
        roomUsers.set(roomId, new Map());
      }
      roomUsers.get(roomId).set(socket.id, username);

      const mode = roomRuntimeModes.get(roomId) || 'docker';
      socket.emit('runtime:mode', { roomId, mode });
      io.to(roomId).emit('room:users', { users: getUsersInRoom(roomId) });
    });

    // 2. Real-time collaborative code sync (Shared Contract)
    socket.on('code:change', ({ roomId, fileName, content } = {}) => {
      if (!roomId || !fileName) return;
      socket.to(roomId).emit('code:update', {
        fileName,
        content,
        senderId: socket.id,
      });
    });

    // Backward-compatible alias from Week 1
    socket.on('file:update', ({ roomId, fileId, content } = {}) => {
      if (!roomId) return;
      socket.to(roomId).emit('file:update', { fileId, content });
    });

    // 3. Code execution bridge (Frontend -> Docker Sandbox -> Terminal)
    socket.on(
      'code:run',
      async ({ roomId, language, code = '', mode = 'docker', filename, sender } = {}) => {
        if (!roomId || !language) return;

        const resolvedSender = sender || socket.data.username || 'Anonymous';
        const meta = { filename, sender: resolvedSender };

        if (mode === 'wasm') {
          io.to(roomId).emit('terminal:output', {
            stream: 'stdout',
            data: '[WASM] Client-side execution mode active.\r\n',
            ...meta,
          });
          io.to(roomId).emit('terminal:exit', { exitCode: 0, ...meta });
          return;
        }

        const executeCode =
          containerManager && typeof containerManager.executeCode === 'function'
            ? containerManager.executeCode
            : null;

        if (!executeCode) {
          io.to(roomId).emit('terminal:output', {
            stream: 'stdout',
            data: `[Lead Bridge] Received ${language} run request (${code.length} bytes). Waiting for Backend 2 executeCode() merge.\r\n`,
            ...meta,
          });
          io.to(roomId).emit('terminal:telemetry', {
            ramMb: 0,
            cpuPercent: 0,
            execTimeMs: 1,
            ...meta,
          });
          io.to(roomId).emit('terminal:exit', { exitCode: 0, ...meta });
          return;
        }

        const startedAt = Date.now();
        try {
          await executeCode({
            roomId,
            language,
            code,
            onStdout: (data) => {
              io.to(roomId).emit('terminal:output', {
                stream: 'stdout',
                data,
                ...meta,
              });
            },
            onStderr: (data) => {
              io.to(roomId).emit('terminal:output', {
                stream: 'stderr',
                data,
                ...meta,
              });
            },
            onTelemetry: ({ ramMb = 0, cpuPercent = 0, execTimeMs } = {}) => {
              io.to(roomId).emit('terminal:telemetry', {
                ramMb,
                cpuPercent,
                execTimeMs: execTimeMs ?? Date.now() - startedAt,
                ...meta,
              });
            },
            onExit: (exitCode = 0) => {
              io.to(roomId).emit('terminal:exit', { exitCode, ...meta });
            },
          });
        } catch (err) {
          io.to(roomId).emit('terminal:output', {
            stream: 'stderr',
            data: `Execution error: ${err.message || 'Docker runner failed'}\r\n`,
            ...meta,
          });
          io.to(roomId).emit('terminal:exit', { exitCode: 1, ...meta });
        }
      }
    );

    const handleStopExecution = async ({ roomId, filename, sender } = {}) => {
      if (!roomId) return;

      const resolvedSender = sender || socket.data.username || 'Anonymous';
      const stopExecution =
        containerManager && typeof containerManager.stopExecution === 'function'
          ? containerManager.stopExecution
          : null;

      if (!stopExecution) {
        io.to(roomId).emit('terminal:output', {
          stream: 'stderr',
          data: 'Stop/cancel is not available on this server.\r\n',
          filename,
          sender: resolvedSender,
        });
        return;
      }

      try {
        await stopExecution(roomId);
      } catch (err) {
        io.to(roomId).emit('terminal:output', {
          stream: 'stderr',
          data: `Failed to stop execution: ${err.message || 'Unknown error'}\r\n`,
          filename,
          sender: resolvedSender,
        });
      }
    };

    socket.on('code:stop', handleStopExecution);
    socket.on('terminal:stop', handleStopExecution);
    socket.on('code:cancel', handleStopExecution);

    // 4. Runtime mode & ping telemetry
    socket.on('runtime:switch', ({ roomId, mode } = {}) => {
      if (!roomId || !mode) return;
      roomRuntimeModes.set(roomId, mode);
      io.to(roomId).emit('runtime:mode', { roomId, mode });
    });

    socket.on('telemetry:ping', (sentAt, callback) => {
      if (typeof callback === 'function') {
        callback(sentAt);
      }
    });

    // 5. Terminal input / resize
    socket.on('terminal:input', ({ roomId, data } = {}) => {
      if (!roomId) return;
      io.to(roomId).emit('terminal:output', { stream: 'stdout', data });
    });

    socket.on('terminal:resize', ({ roomId, cols, rows } = {}) => {
      console.log(`Terminal resize [${roomId}]: ${cols}x${rows}`);
    });

    // 6. Clean disconnect
    socket.on('disconnect', () => {
      leaveCurrentRoom(socket, io);
      console.log(`User disconnected: ${socket.id}`);
    });
  });
}

module.exports = setupSockets;