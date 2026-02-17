# Traffic Update App

A simple web app that checks the Google Maps ETA between two coordinates and emails you when the travel time exceeds a threshold.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file from `.env.example` and fill in your API keys.

3. Run the app:
   ```bash
   npm start
   ```

Open http://localhost:3000

## Notes

- Uses Google Maps Routes API for ETA.
- Email alerts are sent through Mailgun.
- Alerts are throttled by `MIN_ALERT_INTERVAL_MINUTES` to avoid spamming.
