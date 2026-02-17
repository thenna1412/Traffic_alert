const express = require("express");
const path = require("path");
const dotenv = require("dotenv");
const formData = require("form-data");
const Mailgun = require("mailgun.js");

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

const defaultFrom = process.env.COORD_FROM || "12.831059,80.048795";
const defaultTo = process.env.COORD_TO || "12.861653,80.079458";
const thresholdMinutes = Number(process.env.THRESHOLD_MINUTES || 22);
const minAlertIntervalMinutes = Number(process.env.MIN_ALERT_INTERVAL_MINUTES || 15);

let lastAlertAt = 0;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function parseLatLng(value) {
  const parts = value.split(",").map((part) => Number(part.trim()));
  if (parts.length !== 2 || parts.some((part) => Number.isNaN(part))) {
    throw new Error("Invalid coordinates format");
  }
  return { latitude: parts[0], longitude: parts[1] };
}

function parseDurationSeconds(duration) {
  if (typeof duration === "string" && duration.endsWith("s")) {
    const seconds = Number(duration.slice(0, -1));
    return Number.isNaN(seconds) ? null : seconds;
  }
  if (typeof duration === "number") {
    return duration;
  }
  return null;
}

async function fetchRouteInfo(from, to) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GOOGLE_MAPS_API_KEY");
  }
  const baseUrl = "https://routes.googleapis.com/directions/v2:computeRoutes";
  const body = {
    origin: {
      location: {
        latLng: parseLatLng(from)
      }
    },
    destination: {
      location: {
        latLng: parseLatLng(to)
      }
    },
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE"
  };
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "routes.duration,routes.distanceMeters"
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google error ${response.status}: ${text}`);
  }
  const data = await response.json();
  const route = data?.routes?.[0];
  
  if (!route) {
    throw new Error("No route found");
  }
  
  const durationSeconds = parseDurationSeconds(route?.duration);
  const meters = route?.distanceMeters;
  
  if (typeof durationSeconds !== "number") {
    throw new Error("Unexpected Google response format");
  }
  if (typeof meters !== "number") {
    throw new Error("Unexpected Google response format");
  }
  
  return {
    etaMinutes: Math.round(durationSeconds / 60),
    distanceKm: Math.round((meters / 1000) * 10) / 10,
    allRoutes: [{
      etaMinutes: Math.round(durationSeconds / 60),
      distanceKm: Math.round((meters / 1000) * 10) / 10
    }]
  };
}

async function sendAlertEmail(etaMinutes, from, to) {
  const apiKey = process.env.MAILGUN_API_KEY;
  const domain = process.env.MAILGUN_DOMAIN;
  const toEmail = process.env.ALERT_TO;
  const fromEmail = process.env.ALERT_FROM;

  if (!apiKey || !domain || !toEmail || !fromEmail) {
    throw new Error("Missing Mailgun configuration");
  }

  const mailgun = new Mailgun(formData);
  const mg = mailgun.client({ username: "api", key: apiKey });

  const subject = `Traffic Alert: ${etaMinutes} minutes`;
  const text = `Traffic is heavy. ETA is ${etaMinutes} minutes.\nFrom: ${from}\nTo: ${to}`;

  await mg.messages.create(domain, {
    from: fromEmail,
    to: [toEmail],
    subject,
    text
  });
}

function isMailgunConfigured() {
  return Boolean(
    process.env.MAILGUN_API_KEY &&
      process.env.MAILGUN_DOMAIN &&
      process.env.ALERT_TO &&
      process.env.ALERT_FROM
  );
}

app.get("/api/eta", async (req, res) => {
  const from = req.query.from || defaultFrom;
  const to = req.query.to || defaultTo;

  try {
    const { etaMinutes, distanceKm, allRoutes } = await fetchRouteInfo(from, to);
    const shouldAlert = etaMinutes > thresholdMinutes;

    let alertSent = false;
    let alertError = null;
    const now = Date.now();
    const minIntervalMs = minAlertIntervalMinutes * 60 * 1000;

    if (shouldAlert && now - lastAlertAt > minIntervalMs) {
      if (isMailgunConfigured()) {
        await sendAlertEmail(etaMinutes, from, to);
        lastAlertAt = now;
        alertSent = true;
      } else {
        alertError = "Mailgun not configured";
      }
    }

    res.json({
      etaMinutes,
      distanceKm,
      allRoutes,
      thresholdMinutes,
      shouldAlert,
      alertSent,
      alertError
    });
  } catch (error) {
    res.status(500).json({
      error: "Failed to fetch ETA",
      detail: error.message
    });
  }
});

app.listen(port, () => {
  console.log(`Traffic app running on http://localhost:${port}`);
});
