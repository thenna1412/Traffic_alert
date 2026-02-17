const etaEl = document.getElementById("eta");
const distanceEl = document.getElementById("distance");
const statusEl = document.getElementById("status");
const checkButton = document.getElementById("check");
const routesListEl = document.getElementById("routesList");

async function checkEta() {
  statusEl.textContent = "Checking traffic...";
  checkButton.disabled = true;

  try {
    const response = await fetch("/api/eta");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Unable to fetch ETA");
    }

    etaEl.textContent = data.etaMinutes;
    if (typeof data.distanceKm === "number") {
      distanceEl.textContent = `${data.distanceKm} km`;
    } else {
      distanceEl.textContent = "-- km";
    }

    // Display all routes
    if (Array.isArray(data.allRoutes) && data.allRoutes.length > 0) {
      routesListEl.innerHTML = data.allRoutes
        .map(
          (route, idx) =>
            `<div class="route-item"><span>${idx + 1}. ${route.distanceKm} km - ${route.etaMinutes} min</span></div>`
        )
        .join("");
    }

    if (data.shouldAlert) {
      statusEl.textContent = data.alertSent
        ? "Alert sent to email."
        : "Traffic high. Alert already sent recently.";
    } else {
      statusEl.textContent = "Traffic looks good.";
    }
  } catch (error) {
    statusEl.textContent = `Error: ${error.message}`;
    distanceEl.textContent = "-- km";
    routesListEl.innerHTML = "";
  } finally {
    checkButton.disabled = false;
  }
}

checkButton.addEventListener("click", checkEta);

checkEta();
