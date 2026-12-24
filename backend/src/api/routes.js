const express = require('express');
const { randomUUID } = require('crypto');
const mongoose = require('mongoose');
const Room = require('../models/Room');

const router = express.Router();

// Default Starter Files
const starterFiles = [
  {
    name: 'main.py',
    content: '# Welcome to Cloud IDE\nprint("Hello World")',
    language: 'python',
  },
  {
    name: 'index.js',
    content: '// Welcome to Cloud IDE\nconsole.log("Hello World");',
    language: 'javascript',
  },
  {
    name: 'app.cpp',
    content: '// Welcome to Cloud IDE\n#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello World";\n    return 0;\n}',
    language: 'cpp',
  },
];

// Validate individual file
const validateFile = (file) => {
  return (
    file &&
    typeof file.name === 'string' &&
    file.name.trim().length > 0 &&
    typeof file.content === 'string' &&
    typeof file.language === 'string'
  );
};

// Health Check
router.get('/health', (req, res) => {
  const isDatabaseConnected = mongoose.connection.readyState === 1;

  res.status(isDatabaseConnected ? 200 : 503).json({
    status: isDatabaseConnected ? 'ok' : 'error',
    server: 'running',
    database: isDatabaseConnected ? 'connected' : 'disconnected',
  });
});

// Create Room
router.post('/rooms', async (req, res) => {
  try {
    const { roomId, owner, files } = req.body;

    if (roomId !== undefined && (typeof roomId !== 'string' || !roomId.trim())) {
      return res.status(400).json({
        success: false,
        message: 'roomId must be a non-empty string',
      });
    }

    if (owner !== undefined && typeof owner !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Owner must be a string',
      });
    }

    if (files !== undefined && !Array.isArray(files)) {
      return res.status(400).json({
        success: false,
        message: 'Files must be an array',
      });
    }

    if (files && !files.every(validateFile)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid file data',
      });
    }

    const targetRoomId = roomId ? roomId.trim() : randomUUID();

    const existing = await Room.findOne({ roomId: targetRoomId });
    if (existing) {
      return res.status(200).json({
        success: true,
        message: 'Room already exists',
        room: existing,
      });
    }

    const room = await Room.create({
      roomId: targetRoomId,
      owner: owner?.trim() || 'Anonymous',
      files: files && files.length > 0 ? files : starterFiles,
    });

    res.status(201).json({
      success: true,
      message: 'Room created successfully',
      room,
    });
  } catch (error) {
    console.error('Create room error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to create room',
    });
  }
});

// Get Recent Rooms
router.get('/rooms', async (req, res) => {
  try {
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      50
    );

    const rooms = await Room.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .select('-history');

    res.status(200).json({
      success: true,
      count: rooms.length,
      rooms,
    });
  } catch (error) {
    console.error('Get recent rooms error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch recent rooms',
    });
  }
});

// Get Room History (Snapshot Listing)
router.get('/rooms/:roomId/history', async (req, res) => {
  try {
    const { roomId } = req.params;

    const room = await Room.findOne({ roomId }).select('history');

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const snapshots = room.history
      .slice()
      .reverse()
      .map((snapshot) => ({
        snapshotId: snapshot._id,
        savedAt: snapshot.savedAt,
        fileCount: snapshot.files.length,
        fileNames: snapshot.files.map((file) => file.name),
      }));

    res.status(200).json({
      success: true,
      count: snapshots.length,
      snapshots,
    });
  } catch (error) {
    console.error('Get room history error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch room history',
    });
  }
});

// Get Single Snapshot (Preview)
router.get('/rooms/:roomId/history/:snapshotId', async (req, res) => {
  try {
    const { roomId, snapshotId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(snapshotId)) {
  return res.status(400).json({
    success: false,
    message: 'Invalid snapshot ID',
  });
}

    const room = await Room.findOne({ roomId }).select('history');

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const snapshot = room.history.id(snapshotId);

    if (!snapshot) {
      return res.status(404).json({
        success: false,
        message: 'Snapshot not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Snapshot fetched successfully',
      snapshot: {
        snapshotId: snapshot._id,
        savedAt: snapshot.savedAt,
        files: snapshot.files,
      },
    });
  } catch (error) {
    console.error('Get snapshot error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch snapshot',
    });
  }
});

// Restore Room Snapshot
router.post('/rooms/:roomId/history/:snapshotId/restore', async (req, res) => {
  try {
    const { roomId, snapshotId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(snapshotId)) {
  return res.status(400).json({
    success: false,
    message: 'Invalid snapshot ID',
  });
}

    const room = await Room.findOne({ roomId });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const snapshot = room.history.id(snapshotId);

    if (!snapshot) {
      return res.status(404).json({
        success: false,
        message: 'Snapshot not found',
      });
    }

    // Copy selected snapshot files before modifying history
    const restoredFiles = snapshot.files.map((file) => ({
      name: file.name,
      content: file.content,
      language: file.language,
    }));

    // Save current files before restoring
    room.history.push({
      files: room.files.map((file) => ({
        name: file.name,
        content: file.content,
        language: file.language,
      })),
      savedAt: new Date(),
    });

    // Keep only the latest 25 snapshots
    if (room.history.length > 25) {
      room.history = room.history.slice(-25);
    }

    // Restore selected snapshot
    room.files = restoredFiles;

    await room.save();

    res.status(200).json({
      success: true,
      message: 'Snapshot restored successfully',
      room,
    });
  } catch (error) {
    console.error('Restore snapshot error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to restore snapshot',
    });
  }
});

// Join / Load Room
router.get('/rooms/:roomId', async (req, res) => {
  try {
    const room = await Room.findOne({
      roomId: req.params.roomId,
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Room loaded successfully',
      room,
    });
  } catch (error) {
    console.error('Load room error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to load room',
    });
  }
});

// Save / Update All Files
router.put('/rooms/:roomId/files', async (req, res) => {
  try {
    const { files } = req.body;

    if (!Array.isArray(files) || !files.every(validateFile)) {
      return res.status(400).json({
        success: false,
        message: 'Valid files array is required',
      });
    }

    const room = await Room.findOne({
      roomId: req.params.roomId,
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // Store previous state before updating
    room.history.push({
      files: room.files.map((file) => ({
        name: file.name,
        content: file.content,
        language: file.language,
      })),
      savedAt: new Date(),
    });

    // Keep only the latest 25 snapshots
    if (room.history.length > 25) {
      room.history = room.history.slice(-25);
    }

    room.files = files;
    await room.save();

    res.status(200).json({
      success: true,
      message: 'Files saved successfully',
      room,
    });
  } catch (error) {
    console.error('Save files error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to save files',
    });
  }
});

// Add Individual File
router.post('/rooms/:roomId/files', async (req, res) => {
  try {
    const { name, content = '', language = 'javascript' } = req.body;

    if (!validateFile({ name, content, language })) {
      return res.status(400).json({
        success: false,
        message: 'Invalid file data',
      });
    }

    const room = await Room.findOne({
      roomId: req.params.roomId,
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    if (room.files.some((file) => file.name === name.trim())) {
      return res.status(409).json({
        success: false,
        message: 'File already exists',
      });
    }

    room.files.push({
      name: name.trim(),
      content,
      language,
    });

    await room.save();

    res.status(201).json({
      success: true,
      message: 'File added successfully',
      room,
    });
  } catch (error) {
    console.error('Add file error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to add file',
    });
  }
});

// Delete Individual File
router.delete('/rooms/:roomId/files/:fileName', async (req, res) => {
  try {
    const { roomId, fileName } = req.params;

    const room = await Room.findOne({ roomId });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const fileIndex = room.files.findIndex(
      (file) => file.name === fileName
    );

    if (fileIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'File not found',
      });
    }

    room.files.splice(fileIndex, 1);
    await room.save();

    res.status(200).json({
      success: true,
      message: 'File deleted successfully',
      room,
    });
  } catch (error) {
    console.error('Delete file error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to delete file',
    });
  }
});

module.exports = router;