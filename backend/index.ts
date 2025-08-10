import "dotenv/config";
import express from "express";
import cors from "cors";
import { createServer } from "http";
import connectDb from "./utils/connectDb";
import signIn from "./controllers/auth/sign-in";
import verifyToken from "./middlewares/verifyToken";
import { adminLogin, adminLogout } from "./controllers/auth/adminAuth";
import { createVideo, deleteVideo, getVideos } from "./controllers/admin/video";
import {
  createCarouselItem,
  deleteCarouselItem,
  getCarouselItems,
} from "./controllers/admin/carousel";
import {
  getCarouselItems as getUserCarouselItems,
  getVideos as getUserVideos,
  getContacts as getUserContacts,
} from "./controllers/user/data";
import Contact from "./models/contacts";
import Admin from "./models/admin";
import {
  createContact,
  deleteContact,
  getContacts,
} from "./controllers/admin/contact";
import editProfile from "./controllers/user/edit";
import signOut from "./controllers/auth/sign-out";

// Import new controllers
import { submitFeedback, getUserFeedback } from "./controllers/user/feedback";
import {
  submitCollectionRequest,
  getUserRequests,
  getRequestDetails,
} from "./controllers/user/collectionRequest";
import { getAreaData } from "./controllers/user/areaData";
import {
  updateDriverLocation,
  getDriverRequests,
  updateRequestStatus,
  getAvailableRequests,
  acceptRequest,
  createAvailability,
  listAvailability,
  deleteAvailability,
} from "./controllers/driver/driverController";
import {
  getAllFeedback,
  updateFeedbackStatus,
  getAllRequests,
  assignDriverToRequest,
  getDriverLocations,
  getRequestStats,
} from "./controllers/admin/adminController";
import {
  getDashboardStats,
  getWasteTypeStats,
  getPickupsOverTime,
  getUserDriverRatio,
} from "./controllers/admin/analytics";
import {
  createRoute,
  getDriverRoutes,
  updateRouteStop,
  startRoute,
  endRoute,
} from "./controllers/driver/routeController";
import {
  createGeoFence,
  getGeoFences,
  updateGeoFence,
  deleteGeoFence,
} from "./controllers/admin/geoFenceController";

// Import socket manager
import SocketManager from "./socket/socketManager";

const app = express();
const server = createServer(app);
const PORT = process.env.PORT || 3000;

// Initialize socket manager
const socketManager = SocketManager.initialize(server);

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.send("Server is running");
});

// Admin routes (no token verification needed for login)
app.post("/api/admin/login", adminLogin);
app.post("/api/admin/verify", verifyToken);

// User and driver routes (no token verification needed for login/register)
app.post("/api/sign-in/:type", signIn);
app.post("/api/sign-out", verifyToken, signOut);

// Protected routes (require token verification)
app.use(verifyToken);

// Admin routes
app.post("/api/admin/logout", adminLogout);
app.post("/api/admin/videos", createVideo);
app.get("/api/admin/videos", getVideos);
app.delete("/api/admin/videos", deleteVideo);

app.post("/api/admin/carousel", createCarouselItem);
app.get("/api/admin/carousel", getCarouselItems);
app.delete("/api/admin/carousel", deleteCarouselItem);

app.post("/api/admin/contacts", createContact);
app.get("/api/admin/contacts", getContacts);
app.delete("/api/admin/contacts", deleteContact);

// New admin routes
app.get("/api/admin/feedback", getAllFeedback);
app.put("/api/admin/feedback/:feedbackId", updateFeedbackStatus);
app.get("/api/admin/requests", getAllRequests);
app.put("/api/admin/requests/:requestId/assign", assignDriverToRequest);
app.get("/api/admin/driver-locations", getDriverLocations);
app.get("/api/admin/stats", getRequestStats);

// Analytics routes
app.get("/api/admin/analytics/dashboard", getDashboardStats);
app.get("/api/admin/analytics/waste-types", getWasteTypeStats);
app.get("/api/admin/analytics/pickups-over-time", getPickupsOverTime);
app.get("/api/admin/analytics/user-driver-ratio", getUserDriverRatio);

// Driver route management
app.post("/api/driver/routes", createRoute);
app.get("/api/driver/routes", getDriverRoutes);
app.put("/api/driver/routes/:routeId/stops/:stopIndex", updateRouteStop);
app.post("/api/driver/routes/:routeId/start", startRoute);
app.post("/api/driver/routes/:routeId/end", endRoute);

// Admin geo-fencing
app.post("/api/admin/geo-fences", createGeoFence);
app.get("/api/admin/geo-fences", getGeoFences);
app.put("/api/admin/geo-fences/:geoFenceId", updateGeoFence);
app.delete("/api/admin/geo-fences/:geoFenceId", deleteGeoFence);

// User routes
app.get("/api/user/carousel", getUserCarouselItems);
app.get("/api/user/videos", getUserVideos);
app.get("/api/user/contacts", getUserContacts);
app.post("/api/user/edit", editProfile);

// New user routes
app.post("/api/user/feedback", submitFeedback);
app.get("/api/user/feedback", getUserFeedback);
app.post("/api/user/requests", submitCollectionRequest);
app.get("/api/user/requests", getUserRequests);
app.get("/api/user/requests/:requestId", getRequestDetails);
app.get("/api/user/area-data", getAreaData);

// Driver routes
app.post("/api/driver/location", updateDriverLocation);
app.get("/api/driver/requests", getDriverRequests);
app.put("/api/driver/requests/:requestId/status", updateRequestStatus);
app.get("/api/driver/available-requests", getAvailableRequests);
app.post("/api/driver/requests/:requestId/accept", acceptRequest);
app.post("/api/driver/availability", createAvailability);
app.get("/api/driver/availability", listAvailability);
app.delete("/api/driver/availability/:availabilityId", deleteAvailability);

connectDb().then(() => {
  server.listen(PORT, async () => {
    console.log(`Server is running on http://localhost:${PORT}`);

    // Create default contacts if none exist
    const existingContacts = await Contact.countDocuments();
    if (existingContacts === 0) {
      await Contact.create({
        title: "Police",
        subTitle: "Emergency Assistance",
        phone: "100",
        icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" /></svg>',
      });
      await Contact.create({
        title: "Fire Department",
        subTitle: "Fire & Rescue",
        phone: "101",
        icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6"><path stroke-linecap="round" stroke-linejoin="round" d="M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z" /><path stroke-linecap="round" stroke-linejoin="round" d="M12 18a3.75 3.75 0 0 0 .495-7.468 5.99 5.99 0 0 0-1.925 3.547 5.975 5.975 0 0 1-2.133-1.001A3.75 3.75 0 0 0 12 18Z" /></svg>',
      });
      await Contact.create({
        title: "Ambulance",
        subTitle: "Medical Emergency",
        phone: "102",
        icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6"><path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" /></svg>',
      });
    }

    // Create default admin if none exists
    const existingAdmin = await Admin.countDocuments();
    if (existingAdmin === 0) {
      await Admin.create({
        username: "admin",
        password: "admin123",
        tokenUid: "",
      });
      console.log("Default admin created: username: admin, password: admin123");
    }
  });
});
