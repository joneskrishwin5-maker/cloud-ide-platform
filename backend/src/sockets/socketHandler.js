const roomRuntimeModes = new Map();

function setupSockets(io) {
  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on('room:join', ({ roomId, username }) => {
      socket.join(roomId);
      const mode = roomRuntimeModes.get(roomId) || 'wasm';
      socket.emit('runtime:mode', { roomId, mode });
      socket.to(roomId).emit('room:user-joined', { id: socket.id, username });
    });

    socket.on('file:update', ({ roomId, fileId, content }) => {
      socket.to(roomId).emit('file:update', { fileId, content });
    });

    socket.on('runtime:switch', ({ roomId, mode }) => {
      roomRuntimeModes.set(roomId, mode);
      io.to(roomId).emit('runtime:mode', { roomId, mode });
    });

    // Temporary echo for Week 1 (connects to Docker node-pty in Week 2)
    socket.on('terminal:input', ({ roomId, data }) => {
      io.to(roomId).emit('terminal:output', data);
    });

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
    });
  });
}

module.exports = setupSockets;