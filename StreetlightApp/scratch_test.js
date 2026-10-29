const http = require('http');

async function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(data);
        }
      });
    }).on('error', reject);
  });
}

async function run() {
  try {
    const devices = await fetchJSON('http://localhost:5001/api/devices');
    const telemetry = await fetchJSON('http://localhost:5001/smartlight/all-data');
    console.log("DEVICES:");
    console.log(JSON.stringify(devices.slice(0, 3), null, 2));
    console.log("TELEMETRY:");
    console.log(JSON.stringify(telemetry, null, 2));
  } catch (err) {
    console.error(err);
  }
}
run();
