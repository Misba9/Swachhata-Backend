import mongoose, { Schema, Document } from "mongoose";

export interface IVideo extends Document {
  url: string;
  title: string;
  description: string;
  duration: string;
  views: string;
  likes: string;
}

const VideoSchema = new Schema<IVideo>(
  {
    url: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    duration: { type: String, required: true },
    views: { type: String, required: true },
    likes: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const Video = mongoose.model<IVideo>("Video", VideoSchema);

export default Video;
