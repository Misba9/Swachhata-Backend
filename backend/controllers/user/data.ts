import type { Request, Response } from "express";
import CarouselItem from "../../models/carouselItem";
import Video from "../../models/video";
import Contact from "../../models/contacts";

export async function getCarouselItems(req: Request, res: Response) {
  const carouselItems = await CarouselItem.find().select("imageUrl link");
  res.status(200).json(carouselItems);
}

export async function getVideos(req: Request, res: Response) {
  const videos = await Video.find()
    .sort({ createdAt: -1 })
    .select("url title description duration views likes");
  res.status(200).json(videos);
}

export async function getContacts(req: Request, res: Response) {
  const contacts = await Contact.find().select("title subTitle phone icon");
  res.status(200).json(contacts);
}
