import mongoose from 'mongoose';

const GroupSchema = new mongoose.Schema(
  {
    groupName: {
      type: String,
      required: [true, 'Please provide a group name'],
      trim: true,
    },
    groupImage: {
      type: String,
      default: '',
    },
    description: {
      type: String,
      maxlength: [250, 'Description cannot exceed 250 characters'],
      default: '',
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    admins: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
    },
    unreadCount: {
      type: Map,
      of: Number,
      default: {}, // userId -> count
    },
    bannedMembers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Indexes
GroupSchema.index({ members: 1 });

const Group = mongoose.model('Group', GroupSchema);
export default Group;
