import type { Request, Response } from "express";
import Feedback from "../../models/feedback";

export const submitFeedback = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const {
      feedbackType,
      rating,
      relatedService,
      message,
      contact,
      wantResponse,
      contactTime,
    } = req.body;

    const feedback = await Feedback.create({
      userId,
      feedbackType,
      rating,
      relatedService,
      message,
      contact,
      wantResponse,
      contactTime,
    });

    res.status(201).json({
      success: true,
      message: "Feedback submitted successfully",
      data: feedback,
    });
  } catch (error) {
    console.error("Error submitting feedback:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getUserFeedback = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { count = null } = req.query;

    if (count) {
      const feedback = await Feedback.countDocuments({ userId });
      const lastFeedback = await Feedback.findOne({ userId })
        .sort({ createdAt: -1 })
        .select("_id");
      res.json({
        success: true,
        data: {
          count: feedback,
          lastFeedback,
        },
      });
      return;
    }

    const feedback = await Feedback.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      data: feedback,
    });
  } catch (error) {
    console.error("Error fetching user feedback:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
