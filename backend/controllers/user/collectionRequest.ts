import type { Request, Response } from "express";
import CollectionRequest from "../../models/collectionRequest";
import DriverLocation from "../../models/driverLocation";
import User from "../../models/user";
import DriverAssignmentService from "../../services/driverAssignmentService";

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

// Reverse geocoding via Nominatim
const reverseGeocode = async (coords: { lat: number; lng: number }) => {
  const url = `https://nominatim.openstreetmap.org/reverse?lat=${coords.lat}&lon=${coords.lng}&format=jsonv2`;
  const response = await fetch(url, {
    headers: {
      "User-Agent": "swachhata-app/1.0 (+contact@example.com)",
    },
  });
  if (!response.ok) {
    throw new Error(`Reverse geocode failed with status ${response.status}`);
  }
  const data = (await response.json()) as any;
  const a = data?.address || {};
  const city = a.city || a.city_district || a.town || a.suburb || null;
  const district = a.city_district || a.county || a.state_district || null;
  const state = a.state || null;
  return { city, district, state };
};

// Helper function to find nearest available driver
const findNearestDriver = async (pickupCoords: {
  lat: number;
  lng: number;
}) => {
  const onlineDrivers = await DriverLocation.find({ isOnline: true })
    .populate("driverId", "name phoneNumber")
    .exec();

  if (onlineDrivers.length === 0) return null;

  let nearestDriver = null;
  let minDistance = Infinity;

  for (const driverLocation of onlineDrivers) {
    const distance = calculateDistance(
      pickupCoords.lat,
      pickupCoords.lng,
      driverLocation.location.lat,
      driverLocation.location.lng
    );

    if (distance < minDistance) {
      minDistance = distance;
      nearestDriver = driverLocation;
    }
  }

  return nearestDriver;
};

// Helper function to calculate estimated wait time
const calculateEstimatedWaitTime = async (): Promise<number> => {
  const onlineDrivers = await DriverLocation.countDocuments({ isOnline: true });
  const queuedRequests = await CollectionRequest.countDocuments({
    status: { $in: ["pending", "queued"] },
  });

  if (onlineDrivers === 0) {
    // No drivers available - estimate based on historical data
    return 120; // 2 hours default
  }

  // Rough estimate: 30 minutes per request per driver
  const estimatedMinutes = Math.ceil((queuedRequests / onlineDrivers) * 30);
  return Math.max(estimatedMinutes, 15); // Minimum 15 minutes
};

// Helper function to assign queue position
const assignQueuePosition = async (): Promise<number> => {
  const lastQueuedRequest = await CollectionRequest.findOne({
    status: { $in: ["pending", "queued"] },
  }).sort({ queuePosition: -1 });

  return (lastQueuedRequest?.queuePosition || 0) + 1;
};

export const submitCollectionRequest = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const {
      requestType,
      contactName,
      contactPhone,
      wasteType,
      debrisType,
      address,
      // optional geographic fields coming from client
      city,
      district,
      state,
      pickupCoords,
      pickupDate,
      pickupTime,
      quantity,
      volume,
      weight,
      instructions,
      accessNotes,
      hazardous,
      loadingHelp,
      photos,
    } = req.body;

    // Validate pickupCoords
    if (
      !pickupCoords ||
      typeof pickupCoords !== "object" ||
      !pickupCoords.lat ||
      !pickupCoords.lng
    ) {
      console.error("Invalid pickupCoords:", pickupCoords);
      res.status(400).json({
        error:
          "Invalid pickup coordinates. Please select a location on the map.",
      });
      return;
    }

    // Use the driver assignment service to process the request
    // If geo fields are missing, reverse geocode from coordinates
    let normalizedCity = city;
    let normalizedDistrict = district;
    let normalizedState = state;

    try {
      if (!normalizedCity || !normalizedState || !normalizedDistrict) {
        const geo = await reverseGeocode(pickupCoords);
        if (geo) {
          normalizedCity = normalizedCity || geo.city;
          normalizedDistrict = normalizedDistrict || geo.district;
          normalizedState = normalizedState || geo.state;
        }
      }
    } catch (e) {
      console.warn("Reverse geocoding failed, proceeding without geo enrichment:", (e as Error).message);
    }

    const driverAssignmentService = DriverAssignmentService.getInstance();
    const result = await driverAssignmentService.processNewRequest({
      userId,
      requestType,
      contactName,
      contactPhone,
      wasteType,
      debrisType,
      address,
      city: normalizedCity ?? null,
      district: normalizedDistrict ?? null,
      state: normalizedState ?? null,
      pickupCoords,
      pickupDate,
      pickupTime,
      quantity,
      volume,
      weight,
      instructions,
      accessNotes,
      hazardous,
      loadingHelp,
      photos,
    });

    res.status(201).json({
      success: true,
      message:
        result.status === "assigned"
          ? "Collection request submitted and driver assigned successfully"
          : "Collection request submitted and added to queue",
      data: {
        ...result.request.toObject(),
        status: result.status,
        estimatedWaitTime: result.estimatedWaitTime,
        queuePosition: result.queuePosition,
      },
    });
  } catch (error) {
    console.error("Error submitting collection request:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getUserRequests = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const requests = await CollectionRequest.find({ userId })
      .populate("assignedDriver", "name phoneNumber")
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      data: requests,
    });
  } catch (error) {
    console.error("Error fetching user requests:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getRequestDetails = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { requestId } = req.params;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const request = await CollectionRequest.findOne({
      _id: requestId,
      userId,
    }).populate("assignedDriver", "name phoneNumber");

    if (!request) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    res.json({
      success: true,
      data: request,
    });
  } catch (error) {
    console.error("Error fetching request details:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
