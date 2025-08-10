import mongoose, { Schema, Document } from "mongoose";

export interface IContact extends Document {
  title: string;
  subTitle: string;
  phone: string;
  icon: string;
}

const ContactSchema = new Schema<IContact>(
  {
    title: { type: String, required: true },
    subTitle: { type: String, required: true },
    phone: { type: String, required: true },
    icon: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const Contact = mongoose.model<IContact>("Contact", ContactSchema);

export default Contact;
