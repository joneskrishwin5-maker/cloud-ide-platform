const roomRuntimeModes = new Map(); // roomId -> 'wasm' | 'docker'
const roomUsers = new Map();        // roomId -> Map(socketId -> username)

function getUsersInRoom(roomId) {
  const users = roomUsers.get(roomId);
  return users ? Array.from(users.entries()).map(([id, username]) => ({ id, username })) : [];
}

function setupSockets(io) {
  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on('room:join', ({ roomId, username = 'Anonymous' }) => {
      socket.join(roomId);
      socket.data.roomId = roomId;

      if (!roomUsers.has(roomId)) {
        roomUsers.set(roomId, new Map());
      }
      roomUsers.get(roomId).set(socket.id, username);

      const mode = roomRuntimeModes.get(roomId) || 'wasm';
      socket.emit('runtime:mode', { roomId, mode });
      io.to(roomId).emit('room:users', getUsersInRoom(roomId));
    });

    socket.on('file:update', ({ roomId, fileId, content }) => {
      socket.to(roomId).emit('file:update', { fileId, content });
    });

    socket.on('runtime:switch', ({ roomId, mode }) => {
      roomRuntimeModes.set(roomId, mode);
      io.to(roomId).emit('runtime:mode', { roomId, mode });
    });

    socket.on('telemetry:ping', (sentAt, callback) => {
      if (typeof callback === 'function') {
        callback(sentAt);
      }
    });

    // Temporary terminal echo for Week 1 (connects to Docker node-pty in Week 2)
    socket.on('terminal:input', ({ roomId, data }) => {
      io.to(roomId).emit('terminal:output', data);
    });

    socket.on('terminal:resize', ({ roomId, cols, rows }) => {
      console.log(`Terminal resize [${roomId}]: ${cols}x${rows}`);
    });

    socket.on('disconnect', () => {
      const { roomId } = socket.data;
      if (roomId && roomUsers.has(roomId)) {
        roomUsers.get(roomId).delete(socket.id);
        if (roomUsers.get(roomId).size === 0) {
          roomUsers.delete(roomId);
        } else {
          io.to(roomId).emit('room:users', getUsersInRoom(roomId));
        }
      }
      console.log(`User disconnected: ${socket.id}`);
    });
  });
}

module.exports = setupSockets;