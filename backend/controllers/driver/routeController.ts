import type { Request, Response } from "express";
import DriverRoute from "../../models/driverRoute";
import DriverLocation from "../../models/driverLocation";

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

// Helper function to optimize route using nearest neighbor algorithm
const optimizeRoute = (stops: any[]) => {
  if (stops.length <= 2) return stops;

  const optimized = [stops[0]]; // Start with first stop
  const unvisited = [...stops.slice(1)];

  while (unvisited.length > 0) {
    const current = optimized[optimized.length - 1];
    let nearestIndex = 0;
    let minDistance = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const distance = calculateDistance(
        current.location.lat,
        current.location.lng,
        unvisited[i].location.lat,
        unvisited[i].location.lng
      );

      if (distance < minDistance) {
        minDistance = distance;
        nearestIndex = i;
      }
    }

    optimized.push(unvisited[nearestIndex]);
    unvisited.splice(nearestIndex, 1);
  }

  return optimized;
};

export const createRoute = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { date, stops } = req.body;

    // Check if route already exists for this date
    const existingRoute = await DriverRoute.findOne({
      driverId,
      date: new Date(date),
    });

    if (existingRoute) {
      res.status(400).json({ error: "Route already exists for this date" });
      return;
    }

    // Optimize route order
    const optimizedStops = optimizeRoute(stops);

    // Calculate total distance and duration
    let totalDistance = 0;
    for (let i = 0; i < optimizedStops.length - 1; i++) {
      totalDistance += calculateDistance(
        optimizedStops[i].location.lat,
        optimizedStops[i].location.lng,
        optimizedStops[i + 1].location.lat,
        optimizedStops[i + 1].location.lng
      );
    }

    const estimatedDuration = Math.ceil(totalDistance * 3); // Rough estimate: 3 minutes per km

    const route = await DriverRoute.create({
      driverId,
      date: new Date(date),
      stops: optimizedStops,
      totalDistance,
      estimatedDuration,
    });

    res.status(201).json({
      success: true,
      message: "Route created successfully",
      data: route,
    });
  } catch (error) {
    console.error("Error creating route:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getDriverRoutes = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { date } = req.query;
    const filter: any = { driverId };

    if (date) {
      filter.date = new Date(date as string);
    }

    const routes = await DriverRoute.find(filter).sort({ date: -1 }).limit(10);

    res.json({
      success: true,
      data: routes,
    });
  } catch (error) {
    console.error("Error fetching routes:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateRouteStop = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    const { routeId, stopIndex } = req.params;
    const { isCompleted } = req.body;

    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const route = await DriverRoute.findOne({
      _id: routeId,
      driverId,
    });

    if (!route) {
      res.status(404).json({ error: "Route not found" });
      return;
    }

    const stopIndexNum = parseInt(stopIndex || "0");
    if (isNaN(stopIndexNum) || stopIndexNum >= route.stops.length) {
      res.status(400).json({ error: "Invalid stop index" });
      return;
    }

    const stop = route.stops[stopIndexNum];
    if (stop) {
      stop.isCompleted = isCompleted;
      if (isCompleted) {
        stop.completedAt = new Date();
      } else {
        stop.completedAt = undefined;
      }
    }

    await route.save();

    res.json({
      success: true,
      message: "Stop updated successfully",
      data: route,
    });
  } catch (error) {
    console.error("Error updating route stop:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const startRoute = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    const { routeId } = req.params;

    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const route = await DriverRoute.findOneAndUpdate(
      {
        _id: routeId,
        driverId,
      },
      {
        startTime: new Date(),
        isActive: true,
      },
      { new: true }
    );

    if (!route) {
      res.status(404).json({ error: "Route not found" });
      return;
    }

    res.json({
      success: true,
      message: "Route started successfully",
      data: route,
    });
  } catch (error) {
    console.error("Error starting route:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const endRoute = async (req: Request, res: Response) => {
  try {
    const driverId = (req as any).user?.id;
    const { routeId } = req.params;

    if (!driverId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const route = await DriverRoute.findOneAndUpdate(
      {
        _id: routeId,
        driverId,
      },
      {
        endTime: new Date(),
        isActive: false,
      },
      { new: true }
    );

    if (!route) {
      res.status(404).json({ error: "Route not found" });
      return;
    }

    res.json({
      success: true,
      message: "Route ended successfully",
      data: route,
    });
  } catch (error) {
    console.error("Error ending route:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
