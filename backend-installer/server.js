require("dotenv").config();

const app = require("./src/app");
const { initMqttClient } = require("./src/services/mqttService");
const { initTelemetryStore, loadFromDb } = require("./src/services/telemetryStore");
const { initCommandStore } = require("./src/services/commandStore");
const { initScheduleDispatcher } = require("./src/services/scheduleDispatcher");
const { initGatewayPolling } = require("./src/services/gatewayStatusService");
const { initStatusSweep } = require("./src/services/statusSweepService");

const PORT = process.env.PORT || 5000;

// Initialize the in-memory telemetry store and command store
initTelemetryStore();
initCommandStore();

// Load from DB then start MQTT and listen
loadFromDb().then(() => {
  // Connect to ChirpStack MQTT for live uplink telemetry
  initMqttClient();
  
  // Start schedule dispatcher
  initScheduleDispatcher();
  
  // Start gateway status polling
  initGatewayPolling();
  
  // Start offline status sweep
  initStatusSweep();
  
  app.listen(PORT, () => {
    console.log(`✅ Smartlight backend running on port ${PORT}`);
  // app.listen(PORT, '0.0.0.0', () => {
  //   console.log(`✅ Smartlight backend running on port ${PORT} (0.0.0.0)`);
    console.log(`📡 ChirpStack Server: ${process.env.CHIRPSTACK_SERVER}`);
    console.log(`🔌 MQTT Host:  ${process.env.CHIRPSTACK_MQTT_HOST}:${process.env.CHIRPSTACK_MQTT_PORT}`);
  });
}).catch(err => {
  console.error("Failed to start server:", err);
});
