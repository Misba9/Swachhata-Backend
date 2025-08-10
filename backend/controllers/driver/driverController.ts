import type { Request, Response } from "express";
import DriverLocation from "../../models/driverLocation";
import CollectionRequest from "../../models/collectionRequest";
import User from "../../models/user";
import DriverAssignmentService from "../../services/driverAssignmentService";
import DriverAvailability from "../../models/driverAvailability";

// Helper function to calculate distance between two coordinates
const calculateDistance = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number => {
  const R = 6371; // Earth's radius in kilometers
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// Helper function to find nearest queued request for a driver
const findNearestQueuedRequest = async (driverLocation: {
  lat: number;
  lng: number;
}) => {
  const queuedRequests = await CollectionRequest.find({
    status: { $in: ["pending", "queued"] },
    assignedDriver: { $exists: false },
  }).sort({ priority: -1, createdAt: 1 }); // Priority first, then FIFO

  if (queuedRequests.length === 0) return null;

  let nearestRequest = null;
  let minDistance = Infinity;

  for (const request of queuedRequests) {
    const distance = calculateDistance(
      driverLocation.lat,
      driverLocation.lng,
      request.pickupCoords.lat,
      request.pickupCoords.lng
    );

    if (distance < minDistance) {
      minDistance = distance;
      nearestRequest = request;
    }
  }

  return nearestRequest;
};

export const updateDriverLocation = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { lat, lng, isOnline, isOnTrip, currentRequestId } = req.body;

    const locationData = {
      driverId,
      location: { lat, lng },
      isOnline: isOnline ?? true,
      isOnTrip: isOnTrip ?? false,
      currentRequestId,
      lastUpdated: new Date(),
    };

    await DriverLocation.findOneAndUpdate({ driverId }, locationData, {
      upsert: true,
      new: true,
    });

    // If driver just went online, try to assign them a queued request
    if (isOnline && !isOnTrip) {
      const driverAssignmentService = DriverAssignmentService.getInstance();
      const assignedRequest = await driverAssignmentService.handleDriverOnline(
        driverId,
        { lat, lng }
      );

      if (assignedRequest) {
        console.log(
          `Auto-assigned request ${assignedRequest._id} to driver ${driverId}`
        );
      }
    }

    res.json({
      success: true,
      message: "Location updated successfully",
    });
  } catch (error) {
    console.error("Error updating driver location:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getDriverRequests = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const driverAssignmentService = DriverAssignmentService.getInstance();
    const requests = await driverAssignmentService.getAvailableRequests(
      driverId
    );

    // Combine and format the response
    const allRequests = [
      ...requests.assigned.map((req) => ({
        ...req.toObject(),
        isAssigned: true,
      })),
      ...requests.available.map((req) => ({
        ...req.toObject(),
        isAssigned: false,
      })),
    ];

    res.json({
      success: true,
      data: allRequests,
    });
  } catch (error) {
    console.error("Error fetching driver requests:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateRequestStatus = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    const { requestId } = req.params;
    const { status, estimatedArrival } = req.body;

    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const updateData: any = { status };
    if (estimatedArrival) {
      updateData.estimatedArrival = new Date(estimatedArrival);
    }

    if (status === "in-progress") {
      updateData.actualArrival = new Date();
    } else if (status === "completed") {
      updateData.actualCompletion = new Date();
    }

    const request = await CollectionRequest.findOneAndUpdate(
      {
        _id: requestId,
        assignedDriver: driverId,
      },
      updateData,
      { new: true }
    ).populate("userId", "name phoneNumber");

    if (!request) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    // If request was completed, try to assign next queued request
    if (status === "completed") {
      const driverAssignmentService = DriverAssignmentService.getInstance();
      const nextRequest = await driverAssignmentService.handleRequestCompleted(
        driverId
      );

      if (nextRequest) {
        console.log(
          `Auto-assigned next request ${nextRequest._id} to driver ${driverId}`
        );
      }
    }

    res.json({
      success: true,
      message: "Request status updated successfully",
      data: request,
    });
  } catch (error) {
    console.error("Error updating request status:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getAvailableRequests = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const driverAssignmentService = DriverAssignmentService.getInstance();
    const requests = await driverAssignmentService.getAvailableRequests(
      driverId
    );

    res.json({
      success: true,
      data: requests.available,
    });
  } catch (error) {
    console.error("Error fetching available requests:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const acceptRequest = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { requestId } = req.params;

    const driverAssignmentService = DriverAssignmentService.getInstance();
    const updatedRequest = await driverAssignmentService.acceptRequest(
      driverId,
      requestId as string
    );

    res.json({
      success: true,
      message: "Request accepted successfully",
      data: updatedRequest,
    });
  } catch (error) {
    console.error("Error accepting request:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// New: create availability slot (auto-online during that window)
export const createAvailability = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { start, end, note } = req.body as { start: string; end: string; note?: string };
    if (!start || !end) {
      res.status(400).json({ error: "start and end are required" });
      return;
    }

    const startDate = new Date(start);
    const endDate = new Date(end);
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || startDate >= endDate) {
      res.status(400).json({ error: "Invalid start/end time" });
      return;
    }

    const slot = await DriverAvailability.create({ driverId, start: startDate, end: endDate, note });

    res.json({ success: true, data: slot });
  } catch (error) {
    console.error("Error creating availability:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// New: list availability slots for the current driver
export const listAvailability = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const slots = await DriverAvailability.find({ driverId }).sort({ start: 1 });
    res.json({ success: true, data: slots });
  } catch (error) {
    console.error("Error listing availability:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// New: delete availability slot
export const deleteAvailability = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    const { availabilityId } = req.params as { availabilityId: string };
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const deleted = await DriverAvailability.findOneAndDelete({
      _id: availabilityId,
      driverId,
    });
    if (!deleted) {
      res.status(404).json({ error: "Availability not found" });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting availability:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
