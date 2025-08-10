import type { Request, Response } from "express";
import Feedback from "../../models/feedback";
import CollectionRequest from "../../models/collectionRequest";
import DriverLocation from "../../models/driverLocation";
import User from "../../models/user";

export const getAllFeedback = async (req: Request, res: Response) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const filter: any = {};
    if (status) {
      filter.status = status;
    }

    const feedback = await Feedback.find(filter)
      .populate("userId", "name email phoneNumber")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await Feedback.countDocuments(filter);

    res.json({
      success: true,
      data: feedback,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error("Error fetching feedback:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateFeedbackStatus = async (req: Request, res: Response) => {
  try {
    const { feedbackId } = req.params;
    const { status, adminResponse } = req.body;

    const feedback = await Feedback.findByIdAndUpdate(
      feedbackId,
      { status, adminResponse },
      { new: true }
    ).populate("userId", "name email phoneNumber");

    if (!feedback) {
      res.status(404).json({ error: "Feedback not found" });
      return;
    }

    res.json({
      success: true,
      message: "Feedback status updated successfully",
      data: feedback,
    });
  } catch (error) {
    console.error("Error updating feedback status:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getAllRequests = async (req: Request, res: Response) => {
  try {
    const { status, requestType, page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const filter: any = {};
    if (status) {
      filter.status = status;
    }
    if (requestType) {
      filter.requestType = requestType;
    }

    const requests = await CollectionRequest.find(filter)
      .populate("userId", "name email phoneNumber")
      .populate("assignedDriver", "name phoneNumber")
      .sort({ priority: -1, createdAt: -1 }) // Priority first, then newest first
      .skip(skip)
      .limit(Number(limit));

    const total = await CollectionRequest.countDocuments(filter);

    res.json({
      success: true,
      data: requests,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error("Error fetching requests:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const assignDriverToRequest = async (req: Request, res: Response) => {
  try {
    const { requestId } = req.params;
    const { driverId } = req.body;

    // Verify driver exists and is a driver
    const driver = await User.findOne({ _id: driverId, isDriver: true });
    if (!driver) {
      res.status(404).json({ error: "Driver not found" });
      return;
    }

    const request = await CollectionRequest.findByIdAndUpdate(
      requestId,
      {
        assignedDriver: driverId,
        status: "assigned",
        queuePosition: null,
        estimatedWaitTime: null,
      },
      { new: true }
    )
      .populate("userId", "name email phoneNumber")
      .populate("assignedDriver", "name phoneNumber");

    if (!request) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    res.json({
      success: true,
      message: "Driver assigned successfully",
      data: request,
    });
  } catch (error) {
    console.error("Error assigning driver:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getDriverLocations = async (req: Request, res: Response) => {
  try {
    const locations = await DriverLocation.find({ isOnline: true })
      .populate("driverId", "name phoneNumber")
      .populate("currentRequestId", "address pickupCoords");

    res.json({
      success: true,
      data: locations,
    });
  } catch (error) {
    console.error("Error fetching driver locations:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getRequestStats = async (req: Request, res: Response) => {
  try {
    const totalRequests = await CollectionRequest.countDocuments();
    const pendingRequests = await CollectionRequest.countDocuments({
      status: "pending",
    });
    const queuedRequests = await CollectionRequest.countDocuments({
      status: "queued",
    });
    const assignedRequests = await CollectionRequest.countDocuments({
      status: "assigned",
    });
    const inProgressRequests = await CollectionRequest.countDocuments({
      status: "in-progress",
    });
    const completedRequests = await CollectionRequest.countDocuments({
      status: "completed",
    });

    const totalDrivers = await User.countDocuments({ isDriver: true });
    const onlineDrivers = await DriverLocation.countDocuments({
      isOnline: true,
    });

    const totalFeedback = await Feedback.countDocuments();
    const pendingFeedback = await Feedback.countDocuments({
      status: "pending",
    });

    res.json({
      success: true,
      data: {
        requests: {
          total: totalRequests,
          pending: pendingRequests,
          queued: queuedRequests,
          assigned: assignedRequests,
          inProgress: inProgressRequests,
          completed: completedRequests,
        },
        drivers: {
          total: totalDrivers,
          online: onlineDrivers,
        },
        feedback: {
          total: totalFeedback,
          pending: pendingFeedback,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching stats:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
