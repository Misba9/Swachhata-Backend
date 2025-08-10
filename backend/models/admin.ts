import mongoose, { Document, Schema } from "mongoose";

// Interface for the Admin document
export interface IAdmin extends Document {
  username: string;
  password: string;
  tokenUid?: string;
}

const AdminSchema = new Schema<IAdmin>(
  {
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    tokenUid: { type: String, default: "", required: false },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const Admin = mongoose.model<IAdmin>("Admin", AdminSchema);

export default Admin;
