import type { Request, Response } from "express";
import GeoFence from "../../models/geoFence";
import DriverLocation from "../../models/driverLocation";

// Helper function to check if a point is within a polygon
const isPointInPolygon = (point: [number, number], polygon: number[][]): boolean => {
  const [x, y] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pointI = polygon[i]!;
    const pointJ = polygon[j]!;
    const xi = pointI[0]!;
    const yi = pointI[1]!;
    const xj = pointJ[0]!;
    const yj = pointJ[1]!;

    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }

  return inside;
};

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
  return R * c * 1000; // Convert to meters
};

export const createGeoFence = async (req: Request, res: Response) => {
  try {
    const { name, area, center, radius, description, notificationMessage } =
      req.body;

    const geoFence = await GeoFence.create({
      name,
      area,
      center,
      radius,
      description,
      notificationMessage,
    });

    res.status(201).json({
      success: true,
      message: "Geo-fence created successfully",
      data: geoFence,
    });
  } catch (error) {
    console.error("Error creating geo-fence:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getGeoFences = async (req: Request, res: Response) => {
  try {
    const geoFences = await GeoFence.find({ isActive: true });

    res.json({
      success: true,
      data: geoFences,
    });
  } catch (error) {
    console.error("Error fetching geo-fences:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateGeoFence = async (req: Request, res: Response) => {
  try {
    const { geoFenceId } = req.params;
    const updateData = req.body;

    const geoFence = await GeoFence.findByIdAndUpdate(geoFenceId, updateData, {
      new: true,
    });

    if (!geoFence) {
      res.status(404).json({ error: "Geo-fence not found" });
      return;
    }

    res.json({
      success: true,
      message: "Geo-fence updated successfully",
      data: geoFence,
    });
  } catch (error) {
    console.error("Error updating geo-fence:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const deleteGeoFence = async (req: Request, res: Response) => {
  try {
    const { geoFenceId } = req.params;

    const geoFence = await GeoFence.findByIdAndUpdate(
      geoFenceId,
      { isActive: false },
      { new: true }
    );

    if (!geoFence) {
      res.status(404).json({ error: "Geo-fence not found" });
      return;
    }

    res.json({
      success: true,
      message: "Geo-fence deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting geo-fence:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Function to check if driver is entering any geo-fence
export const checkGeoFenceEntry = async (
  driverId: string,
  location: { lat: number; lng: number }
) => {
  try {
    const geoFences = await GeoFence.find({ isActive: true });
    const triggeredFences = [];

    for (const fence of geoFences) {
      // Check if driver is within the fence area
      const coords = (fence?.area?.coordinates ?? []) as unknown as number[][][];
      const ring: number[][] = Array.isArray(coords) && coords.length > 0 ? (coords[0] as number[][]) : [];
      const isInPolygon = ring.length > 0 ? isPointInPolygon([location.lng, location.lat], ring) : false;

      // Also check if within radius of center point
      const distanceFromCenter = calculateDistance(
        location.lat,
        location.lng,
        fence.center.lat,
        fence.center.lng
      );

      if (isInPolygon || distanceFromCenter <= fence.radius) {
        triggeredFences.push({
          fenceId: fence._id,
          fenceName: fence.name,
          notificationMessage: fence.notificationMessage,
          distance: distanceFromCenter,
        });
      }
    }

    return triggeredFences;
  } catch (error) {
    console.error("Error checking geo-fence entry:", error);
    return [];
  }
};
