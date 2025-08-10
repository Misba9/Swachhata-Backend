import mongoose, { Schema, Document } from "mongoose";

export interface ICarouselItem extends Document {
  imageUrl: string;
  link: string;
}

const CarouselItemSchema = new Schema<ICarouselItem>({
  imageUrl: { type: String, required: true },
  link: { type: String, required: true },
});

const CarouselItem = mongoose.model<ICarouselItem>(
  "CarouselItem",
  CarouselItemSchema
);

export default CarouselItem;
