/**
 * ChirpStack API Service — replaced by MQTT downlinks.
 */
const { sendDownlink } = require("./mqttService");

module.exports = {
  sendDownlink,
};
