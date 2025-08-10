import type { Request, Response } from "express";
import Video from "../../models/video";

export async function createVideo(req: Request, res: Response) {
  const { url, title, description, duration, views, likes } = req.body;
  const video = await Video.create({
    url,
    title,
    description,
    duration,
    views,
    likes,
  });
  res.status(201).json(video);
}

export async function getVideos(req: Request, res: Response) {
  const videos = await Video.find();
  res.status(200).json(videos);
}

export async function deleteVideo(req: Request, res: Response) {
  const { url } = req.query;
  await Video.findOneAndDelete({ url: url as string });
  res.status(200).json({ message: "Video deleted successfully" });
}
