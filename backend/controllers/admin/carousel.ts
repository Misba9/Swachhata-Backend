import type { Request, Response } from "express";
import CarouselItem from "../../models/carouselItem";

export async function createCarouselItem(req: Request, res: Response) {
  const { imageUrl, link } = req.body;
  const carouselItem = await CarouselItem.create({ imageUrl, link });
  res.status(201).json(carouselItem);
}

export async function getCarouselItems(req: Request, res: Response) {
  const carouselItems = await CarouselItem.find();
  res.status(200).json(carouselItems);
}

export async function deleteCarouselItem(req: Request, res: Response) {
  const { imageUrl } = req.query;
  await CarouselItem.findOneAndDelete({ imageUrl: imageUrl as string });
  res.status(200).json({ message: "Carousel item deleted successfully" });
}
