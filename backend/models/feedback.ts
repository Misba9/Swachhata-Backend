import mongoose, { Document, Schema } from "mongoose";

export interface IFeedback extends Document {
  userId: mongoose.Types.ObjectId;
  feedbackType: string;
  rating?: number;
  relatedService: string;
  message: string;
  contact?: string;
  wantResponse: boolean;
  contactTime?: string;
  status: "pending" | "reviewed" | "responded";
  adminResponse?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FeedbackSchema = new Schema<IFeedback>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    feedbackType: { type: String, required: true },
    rating: { type: Number, min: 1, max: 5 },
    relatedService: { type: String, required: true },
    message: { type: String, required: true },
    contact: { type: String },
    wantResponse: { type: Boolean, default: false },
    contactTime: { type: String },
    status: {
      type: String,
      enum: ["pending", "reviewed", "responded"],
      default: "pending",
    },
    adminResponse: { type: String },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const Feedback = mongoose.model<IFeedback>("Feedback", FeedbackSchema);

export default Feedback;
