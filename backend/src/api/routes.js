const express = require('express');
const { randomUUID } = require('crypto');
const Room = require('../models/Room');

const router = express.Router();

// Health Check
router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Create Room
router.post('/rooms', async (req, res) => {
  try {
    const { owner, files } = req.body;

    const room = await Room.create({
      roomId: randomUUID(),
      owner: owner || 'Anonymous',
      files: Array.isArray(files) ? files : [],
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

// Save Files
router.put('/rooms/:roomId/files', async (req, res) => {
  try {
    const { files } = req.body;

    // Validate files
    if (!Array.isArray(files)) {
      return res.status(400).json({
        success: false,
        message: 'Files must be an array',
      });
    }

    // Find room
    const room = await Room.findOne({
      roomId: req.params.roomId,
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // Replace existing files and save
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

module.exports = router;