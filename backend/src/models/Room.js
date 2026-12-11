const mongoose = require('mongoose');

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
      type: [
        {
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
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Room', roomSchema);