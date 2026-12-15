const mongoose = require('mongoose');

// File Schema
const fileSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  content: {
    type: String,
    default: '',
  },
  language: {
    type: String,
    default: 'javascript',
  },
});

// History Schema
const historySchema = new mongoose.Schema({
  files: {
    type: [fileSchema],
    default: [],
  },
  savedAt: {
    type: Date,
    default: Date.now,
  },
});

// Room Schema
const roomSchema = new mongoose.Schema(
  {
    roomId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    owner: {
      type: String,
      default: 'Anonymous',
    },

    files: {
      type: [fileSchema],
      default: [],
    },

    history: {
      type: [historySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Room', roomSchema);