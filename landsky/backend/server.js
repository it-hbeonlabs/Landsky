require("dotenv").config();

const app = require("./src/app");
const { ensureSecuritySchema } = require("./src/utils/securitySchema");
const { initMqttClient } = require("./src/services/mqttService");
const { initTelemetryStore, loadFromDb } = require("./src/services/telemetryStore");
const { initCommandStore } = require("./src/services/commandStore");
const { initScheduleDispatcher } = require("./src/services/scheduleDispatcher");
const { initGatewayPolling } = require("./src/services/gatewayStatusService");
const { initStatusSweep } = require("./src/services/statusSweepService");

const PORT = process.env.PORT || 5000;

initTelemetryStore();
initCommandStore();

ensureSecuritySchema()
  .then(() => loadFromDb())
  .then(() => {
    initMqttClient();
    initScheduleDispatcher();
    initGatewayPolling();
    initStatusSweep();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`✅ Smartlight backend running on port ${PORT} (0.0.0.0)`);
      console.log(`📡 ChirpStack Server: ${process.env.CHIRPSTACK_SERVER}`);
      console.log(`🔌 MQTT Host:  ${process.env.CHIRPSTACK_MQTT_HOST}:${process.env.CHIRPSTACK_MQTT_PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to start server:", err);
  });
