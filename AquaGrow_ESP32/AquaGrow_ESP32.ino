// ============================================================
//  AEROPONICS / HYDROPONICS IoT SYSTEM  —  LAN DASHBOARD + MQTT
//  ESP32 30-Pin | Arduino IDE | Serial Monitor: 115200 baud
// ============================================================
//
//  STAGE: LAN dashboard (unchanged) + HiveMQ Cloud MQTT bridge (NEW)
//
//  REQUIRED LIBRARIES (Arduino Library Manager):
//  1. DHT sensor library        → by Adafruit
//  2. Adafruit Unified Sensor   → by Adafruit
//  3. LiquidCrystal_I2C         → by Frank de Brabander
//  4. PubSubClient              → by Nick O'Leary          -- NEW
//  5. ArduinoJson (v6.x)        → by Benoit Blanchon        -- NEW
//  (WiFi.h / WebServer.h / ESPmDNS.h / Wire.h / WiFiClientSecure.h
//   are built into the ESP32 core)
//
//  IMPORTANT HARDWARE NOTE:
//  The fan CANNOT be speed-controlled through a simple relay.
//  Relay = only ON/OFF. For variable RPM you need the fan wired
//  through a MOSFET (e.g. IRLZ44N) or a driver like a small
//  L298N, with the ESP32 PWM pin driving the gate. GPIO26 below
//  is the PWM control line, not a relay line.
//
//  GROW LIGHTS: two independent relay-driven grow lights.
//    Grow Light 1 -> GPIO25 (RELAY_GROW1)
//    Grow Light 2 -> GPIO18 (RELAY_GROW2)
//  Both relays assumed ACTIVE-LOW (LOW = ON).
//
//  ESP32 ARDUINO CORE VERSION NOTE:
//  This code uses ledcAttach(pin, freq, res) / ledcWrite(pin, duty)
//  — the ESP32 core v3.x LEDC API. If you're on core v2.x, switch
//  back to ledcSetup/ledcAttachPin and tell me, I'll convert it.
//
//  ------------------------------------------------------------
//  MQTT ADDITIONS (HiveMQ Cloud)
//  ------------------------------------------------------------
//  Topics used (replace {DEVICE_ID} with your actual device id,
//  set below as DEVICE_ID):
//    aquagrow/{DEVICE_ID}/sensors        -> published by ESP32, every ~5s
//    aquagrow/{DEVICE_ID}/status         -> published by ESP32, retained,
//                                            "online" on connect, LWT
//                                            "offline" if it drops
//    aquagrow/{DEVICE_ID}/controls       -> ESP32 SUBSCRIBES, app publishes
//    aquagrow/{DEVICE_ID}/controls/ack   -> ESP32 publishes back the real
//                                            state after acting on a command
//                                            (or on its own automatic changes,
//                                            e.g. fan auto-ramp, so the app
//                                            toggle/slider stays in sync)
//
//  Fill in your own HiveMQ Cloud cluster host + credentials below.
//  Get these from the HiveMQ Cloud console after creating a free
//  cluster: Console -> your cluster -> "Overview" (host) and
//  "Access Management" (create a username/password credential set).
// ============================================================

#include <ArduinoJson.h> // NEW - JSON encode/decode
#include <DHT.h>
#include <ESPmDNS.h>
#include <LiquidCrystal_I2C.h>
#include <PubSubClient.h> // NEW - MQTT client
#include <WebServer.h>
#include <WiFi.h>
#include <WiFiClientSecure.h> // NEW - TLS socket for MQTT
#include <Wire.h>

// ──────────────────────────────────────────
//  WIFI CREDENTIALS  (also used for internet access to HiveMQ)
// ──────────────────────────────────────────
const char *WIFI_SSID = "Pixel 7";
const char *WIFI_PASSWORD = "11111111";
const char *MDNS_NAME = "hydrosys"; // access at http://hydrosys.local

// ──────────────────────────────────────────
//  MQTT / HIVEMQ CLOUD CONFIG
// ──────────────────────────────────────────
const char *MQTT_HOST = "824c20b718d74f9ca559695bb0516e00.s1.eu.hivemq.cloud";
const int MQTT_PORT = 8883; // TLS port
const char *MQTT_USER = "charithAqua";
const char *MQTT_PASS = "charithAqua123";
const char *DEVICE_ID = "aquagrow-01"; // unique per physical unit

String TOPIC_SENSORS, TOPIC_STATUS, TOPIC_CONTROLS, TOPIC_CONTROLS_ACK;

WiFiClientSecure secureClient;
PubSubClient mqttClient(secureClient);

unsigned long lastMqttPublishTime = 0;
const unsigned long MQTT_PUBLISH_INTERVAL = 5000; // sensors every 5s

unsigned long lastMqttReconnectAttempt = 0;
unsigned long mqttReconnectBackoff = 1000;    // starts at 1s
const unsigned long MQTT_BACKOFF_MAX = 30000; // caps at 30s

// snapshot of last-published control state, so we only send an ack
// when something actually changed
bool lastAckFan1On = false, lastAckGrow1 = false, lastAckGrow2 = false;
int lastAckFanPWM = -1;
int lastAckHumidMode = -1;

// ──────────────────────────────────────────
//  PIN DEFINITIONS
// ──────────────────────────────────────────
#define DHT_PIN 4 // DHT22 Data
#define DHT_TYPE DHT22

#define PH_PIN 34          // pH sensor analog
#define TDS_PIN 35         // Conductivity / TDS "pen" sensor analog
#define SOIL_PIN 33        // Soil moisture analog
#define WATER_LEVEL_PIN 32 // Water level analog

#define FAN_PWM_PIN 26 // Fan PWM control (via MOSFET gate)
#define HUMID_PIN                                                              \
  27 // Bypasses humidifier's push button (pulse, not a relay level)
#define RELAY_GROW1 25 // Grow light 1 (LED strip) relay
#define RELAY_GROW2 18 // Grow light 2 (LED strip) relay

// ──────────────────────────────────────────
//  LEDC (PWM) CONFIG FOR FAN
// ──────────────────────────────────────────
#define FAN_LEDC_CHANNEL 0
#define FAN_LEDC_FREQ 100
#define FAN_LEDC_RES 8

// ──────────────────────────────────────────
//  CONSTANTS
// ──────────────────────────────────────────
#define VREF 3.3
#define ADC_MAX 4095
#define SCOUNT 30

float phVoltageAt7 = 2.5;
float phVoltageAt4 = 3.0;

#define WATER_LOW_THRESHOLD 1000
#define WATER_HIGH_THRESHOLD 3000

#define FAN_MIN_TEMP 24.0
#define FAN_MAX_TEMP 34.0
#define FAN_MIN_PWM 60
#define FAN_MAX_PWM 255
#define FAN_RAMP_STEP 2
#define FAN_RAMP_MS 40

// ──────────────────────────────────────────
//  OBJECTS
// ──────────────────────────────────────────
DHT dht(DHT_PIN, DHT_TYPE);
WebServer server(80);
LiquidCrystal_I2C lcd(0x27, 16, 2);

// ──────────────────────────────────────────
//  GLOBAL STATE
// ──────────────────────────────────────────
struct SystemState {
  float temperature = 0;
  float humidity = 0;
  float phValue = 0;
  float tdsValue = 0;
  int soilRaw = 0;
  int soilPercent = 0;
  int waterRaw = 0;
  int waterPercent = 0;

  int humidMode = 0; // 0=OFF, 1=Steady mist, 2=Pulsed mist
  bool growlight1On = false;
  bool growlight2On = false;

  bool fanAutoMode = true;
  int fanTargetPWM = 0;
  int fanCurrentPWM = 0;
} state;

int tdsBuffer[SCOUNT];

unsigned long lastFastReadTime = 0;
unsigned long lastTdsReadTime = 0;
unsigned long lastFanRampTime = 0;
unsigned long lastLcdTime = 0;
int lcdPage = 0;

// ============================================================
//  SENSOR READING FUNCTIONS
// ============================================================

void readDHT22() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t))
    state.temperature = t;
  if (!isnan(h))
    state.humidity = h;
}

void readPH() {
  int raw = analogRead(PH_PIN);
  float voltage = raw * (VREF / ADC_MAX);
  float slope = (7.0 - 4.0) / (phVoltageAt7 - phVoltageAt4);
  state.phValue = 7.0 + slope * (voltage - phVoltageAt7);
}

int getMedianTDS(int *arr, int count) {
  int temp[SCOUNT];
  for (int i = 0; i < count; i++)
    temp[i] = arr[i];
  for (int i = 0; i < count - 1; i++)
    for (int j = i + 1; j < count; j++)
      if (temp[i] > temp[j]) {
        int t = temp[i];
        temp[i] = temp[j];
        temp[j] = t;
      }
  return temp[count / 2];
}

void readTDS() {
  for (int i = 0; i < SCOUNT; i++) {
    tdsBuffer[i] = analogRead(TDS_PIN);
    delay(10);
  }
  int medianRaw = getMedianTDS(tdsBuffer, SCOUNT);
  float voltage = medianRaw * (VREF / ADC_MAX);
  float compCoeff = 1.0 + 0.02 * (state.temperature - 25.0);
  float compV = voltage / compCoeff;
  state.tdsValue =
      (133.42 * pow(compV, 3) - 255.86 * pow(compV, 2) + 857.39 * compV) * 0.5;
}

void readSoil() {
  state.soilRaw = analogRead(SOIL_PIN);
  state.soilPercent = constrain(map(state.soilRaw, ADC_MAX, 0, 0, 100), 0, 100);
}

void readWaterLevel() {
  state.waterRaw = analogRead(WATER_LEVEL_PIN);
  state.waterPercent =
      constrain(map(state.waterRaw, 0, ADC_MAX, 0, 100), 0, 100);
}

// ============================================================
//  FAN CONTROL — sine-eased proportional curve + smooth ramp
// ============================================================

void computeFanTargetFromTemp() {
  if (!state.fanAutoMode)
    return;

  if (state.temperature <= FAN_MIN_TEMP) {
    state.fanTargetPWM = 0;
    return;
  }

  float frac =
      (state.temperature - FAN_MIN_TEMP) / (FAN_MAX_TEMP - FAN_MIN_TEMP);
  frac = constrain(frac, 0.0, 1.0);
  float eased = (1.0 - cos(frac * PI)) / 2.0;
  state.fanTargetPWM = FAN_MIN_PWM + (int)(eased * (FAN_MAX_PWM - FAN_MIN_PWM));
}

void rampFanTowardTarget() {
  if (state.fanCurrentPWM < state.fanTargetPWM) {
    state.fanCurrentPWM =
        min(state.fanCurrentPWM + FAN_RAMP_STEP, state.fanTargetPWM);
  } else if (state.fanCurrentPWM > state.fanTargetPWM) {
    state.fanCurrentPWM =
        max(state.fanCurrentPWM - FAN_RAMP_STEP, state.fanTargetPWM);
  }
  ledcWrite(FAN_PWM_PIN, state.fanCurrentPWM);
}

// ============================================================
//  HUMIDIFIER CONTROL — push-button bypass, 3-MODE CYCLE
// ============================================================

#define HUMID_OFF 0
#define HUMID_STEADY 1
#define HUMID_PULSED 2

void pressHumidButton() {
  digitalWrite(HUMID_PIN, HIGH);
  delay(250);
  digitalWrite(HUMID_PIN, LOW);
  delay(400);
}

void setHumidMode(int targetMode) {
  if (targetMode == state.humidMode)
    return;
  int presses = (targetMode - state.humidMode + 3) % 3;
  for (int i = 0; i < presses; i++)
    pressHumidButton();
  state.humidMode = targetMode;
}

// ============================================================
//  LCD DISPLAY — rotates through pages every 3s
// ============================================================

void updateLCD() {
  lcd.clear();
  switch (lcdPage) {
  case 0:
    lcd.setCursor(0, 1);
    lcd.print("Temp:");
    lcd.print(state.temperature, 1);
    lcd.print((char)223);
    lcd.print("C");
    lcd.setCursor(0, 0);
    lcd.print("Humid:");
    lcd.print(state.humidity, 1);
    lcd.print("%");
    break;
  case 1:
    lcd.setCursor(0, 1);
    lcd.print("pH:");
    lcd.print(state.phValue, 2);
    lcd.setCursor(0, 0);
    lcd.print("TDS:");
    lcd.print(state.tdsValue, 0);
    lcd.print("ppm");
    break;
  case 2:
    lcd.setCursor(0, 1);
    lcd.print("Soil:");
    lcd.print(state.soilPercent);
    lcd.print("%");
    lcd.setCursor(0, 0);
    lcd.print("Water:");
    lcd.print(state.waterPercent);
    lcd.print("%");
    break;
  case 3:
    lcd.setCursor(0, 1);
    lcd.print("Fan:");
    lcd.print((int)((state.fanCurrentPWM / 255.0) * 100));
    lcd.print("% ");
    lcd.print(state.fanAutoMode ? "A" : "M");
    lcd.setCursor(0, 0);
    lcd.print("L1:");
    lcd.print(state.growlight1On ? "On " : "Off");
    lcd.print(" L2:");
    lcd.print(state.growlight2On ? "On" : "Off");
    break;
  }
  lcdPage = (lcdPage + 1) % 4;
}

// ============================================================
//  WEB DASHBOARD  —  embedded HTML/CSS/JS   (LAN mode)
// ============================================================

const char INDEX_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Aeroponics IoT Dashboard</title>
<style>
  :root {
    --bg: #0f1420; --card: #1a2233; --accent: #4fd1c5; --warn: #f6ad55;
    --danger: #fc8181; --text: #e2e8f0; --muted: #8896ab;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; font-family: 'Segoe UI', Roboto, sans-serif;
    background: var(--bg); color: var(--text); padding: 20px;
  }
  h1 { font-size: 1.4rem; margin-bottom: 4px; }
  .sub { color: var(--muted); font-size: 0.85rem; margin-bottom: 20px; }
  .grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 14px;
  }
  .card {
    background: var(--card); border-radius: 14px; padding: 16px 18px;
    box-shadow: 0 4px 14px rgba(0,0,0,0.25);
  }
  .card .label { color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: .5px; }
  .card .value { font-size: 1.9rem; font-weight: 600; margin-top: 4px; }
  .card .unit { font-size: 1rem; color: var(--muted); }
  .status-ok   { color: var(--accent); }
  .status-warn { color: var(--warn); }
  .status-bad  { color: var(--danger); }
  .toggle-row { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; }
  .switch { position: relative; width: 50px; height: 26px; }
  .switch input { opacity: 0; width: 0; height: 0; }
  .slider-toggle {
    position: absolute; cursor: pointer; inset: 0; background: #333d52;
    border-radius: 26px; transition: .2s;
  }
  .slider-toggle:before {
    content: ""; position: absolute; height: 20px; width: 20px; left: 3px; bottom: 3px;
    background: white; border-radius: 50%; transition: .2s;
  }
  input:checked + .slider-toggle { background: var(--accent); }
  input:checked + .slider-toggle:before { transform: translateX(24px); }
  .fan-mode-btns { display: flex; gap: 8px; margin-top: 10px; }
  .fan-mode-btns button {
    flex: 1; padding: 8px; border: none; border-radius: 8px; cursor: pointer;
    background: #333d52; color: var(--text); font-weight: 600;
  }
  .fan-mode-btns button.active { background: var(--accent); color: #0f1420; }
  input[type=range] { width: 100%; margin-top: 10px; accent-color: var(--accent); }
  .bar-bg { background: #333d52; border-radius: 8px; height: 10px; margin-top: 10px; overflow: hidden; }
  .bar-fill { background: var(--accent); height: 100%; transition: width .4s ease; }
  .footer { margin-top: 22px; color: var(--muted); font-size: 0.75rem; text-align: center; }
</style>
</head>
<body>

<h1>🌱 Aeroponics IoT Dashboard</h1>
<div class="sub">LAN mode — live sensor data, updates every 2s</div>

<div class="grid">

  <div class="card">
    <div class="label">Temperature</div>
    <div class="value" id="temp">--<span class="unit">°C</span></div>
  </div>

  <div class="card">
    <div class="label">Humidity</div>
    <div class="value" id="humidity">--<span class="unit">%</span></div>
  </div>

  <div class="card">
    <div class="label">pH Level</div>
    <div class="value" id="ph">--</div>
    <div class="sub" id="phStatus"></div>
  </div>

  <div class="card">
    <div class="label">Conductivity / TDS</div>
    <div class="value" id="tds">--<span class="unit">ppm</span></div>
    <div class="sub" id="tdsStatus"></div>
  </div>

  <div class="card">
    <div class="label">Soil Moisture</div>
    <div class="value" id="soil">--<span class="unit">%</span></div>
    <div class="bar-bg"><div class="bar-fill" id="soilBar" style="width:0%"></div></div>
  </div>

  <div class="card">
    <div class="label">Water Basket Level</div>
    <div class="value" id="water">--<span class="unit">%</span></div>
    <div class="bar-bg"><div class="bar-fill" id="waterBar" style="width:0%"></div></div>
    <div class="sub" id="waterStatus"></div>
  </div>

  <div class="card">
    <div class="label">Fan Speed</div>
    <div class="value" id="fanPercent">--<span class="unit">%</span></div>
    <div class="bar-bg"><div class="bar-fill" id="fanBar" style="width:0%"></div></div>
    <div class="fan-mode-btns">
      <button id="fanAutoBtn" onclick="setFanMode(true)">Auto</button>
      <button id="fanManualBtn" onclick="setFanMode(false)">Manual</button>
    </div>
    <input type="range" min="0" max="100" id="fanSlider" oninput="setFanSpeed(this.value)" disabled>
  </div>

  <div class="card">
    <div class="label">Humidifier</div>
    <div class="value" id="humidState" style="font-size:1.2rem;">Off</div>
    <div class="fan-mode-btns">
      <button id="humidOffBtn" onclick="setHumidMode(0)">Off</button>
      <button id="humidSteadyBtn" onclick="setHumidMode(1)">Steady</button>
      <button id="humidPulseBtn" onclick="setHumidMode(2)">Pulsed</button>
    </div>
  </div>

  <div class="card">
    <div class="label">Grow Light 1</div>
    <div class="toggle-row">
      <span id="grow1State">OFF</span>
      <label class="switch">
        <input type="checkbox" id="grow1Toggle" onchange="toggleGrow(1, this.checked)">
        <span class="slider-toggle"></span>
      </label>
    </div>
  </div>

  <div class="card">
    <div class="label">Grow Light 2</div>
    <div class="toggle-row">
      <span id="grow2State">OFF</span>
      <label class="switch">
        <input type="checkbox" id="grow2Toggle" onchange="toggleGrow(2, this.checked)">
        <span class="slider-toggle"></span>
      </label>
    </div>
  </div>

</div>

<div class="footer">ESP32 Aeroponics Controller &middot; LAN dashboard &middot; MQTT bridge active</div>

<script>
let fanAuto = true;

async function refresh() {
  try {
    const res = await fetch('/data');
    const d = await res.json();

    document.getElementById('temp').innerHTML = d.temperature.toFixed(1) + '<span class="unit">°C</span>';
    document.getElementById('humidity').innerHTML = d.humidity.toFixed(1) + '<span class="unit">%</span>';
    document.getElementById('ph').innerText = d.ph.toFixed(2);
    document.getElementById('tds').innerHTML = d.tds.toFixed(0) + '<span class="unit">ppm</span>';
    document.getElementById('soil').innerHTML = d.soilPercent + '<span class="unit">%</span>';
    document.getElementById('soilBar').style.width = d.soilPercent + '%';
    document.getElementById('water').innerHTML = d.waterPercent + '<span class="unit">%</span>';
    document.getElementById('waterBar').style.width = d.waterPercent + '%';

    const phEl = document.getElementById('phStatus');
    if (d.ph < 5.5) { phEl.innerText = 'Too low'; phEl.className='sub status-bad'; }
    else if (d.ph > 6.5) { phEl.innerText = 'Too high'; phEl.className='sub status-bad'; }
    else { phEl.innerText = 'Optimal range'; phEl.className='sub status-ok'; }

    const tdsEl = document.getElementById('tdsStatus');
    if (d.tds < 800) { tdsEl.innerText = 'Nutrients low'; tdsEl.className='sub status-warn'; }
    else if (d.tds > 1600) { tdsEl.innerText = 'Nutrients high'; tdsEl.className='sub status-warn'; }
    else { tdsEl.innerText = 'In range'; tdsEl.className='sub status-ok'; }

    const waterEl = document.getElementById('waterStatus');
    if (d.waterPercent < 25) { waterEl.innerText = 'Critical low'; waterEl.className='sub status-bad'; }
    else if (d.waterPercent < 60) { waterEl.innerText = 'Medium'; waterEl.className='sub status-warn'; }
    else { waterEl.innerText = 'OK'; waterEl.className='sub status-ok'; }

    const fanPct = Math.round((d.fanCurrentPWM / 255) * 100);
    document.getElementById('fanPercent').innerHTML = fanPct + '<span class="unit">%</span>';
    document.getElementById('fanBar').style.width = fanPct + '%';

    fanAuto = d.fanAutoMode;
    document.getElementById('fanAutoBtn').className = fanAuto ? 'active' : '';
    document.getElementById('fanManualBtn').className = !fanAuto ? 'active' : '';
    const slider = document.getElementById('fanSlider');
    slider.disabled = fanAuto;
    if (fanAuto) slider.value = fanPct;

    const modeNames = ['Off', 'Steady', 'Pulsed'];
    document.getElementById('humidState').innerText = modeNames[d.humidMode];
    document.getElementById('humidOffBtn').className = d.humidMode === 0 ? 'active' : '';
    document.getElementById('humidSteadyBtn').className = d.humidMode === 1 ? 'active' : '';
    document.getElementById('humidPulseBtn').className = d.humidMode === 2 ? 'active' : '';

    document.getElementById('grow1Toggle').checked = d.growlight1On;
    document.getElementById('grow1State').innerText = d.growlight1On ? 'ON' : 'OFF';
    document.getElementById('grow2Toggle').checked = d.growlight2On;
    document.getElementById('grow2State').innerText = d.growlight2On ? 'ON' : 'OFF';

  } catch (e) { console.log('refresh failed', e); }
}

function setHumidMode(mode) {
  fetch('/humid?mode=' + mode);
}
function toggleGrow(num, state) {
  fetch('/growlight?light=' + num + '&state=' + (state ? 1 : 0));
  document.getElementById('grow' + num + 'State').innerText = state ? 'ON' : 'OFF';
}
function setFanMode(auto) {
  fetch('/fanmode?auto=' + (auto ? 1 : 0));
  document.getElementById('fanSlider').disabled = auto;
}
function setFanSpeed(percent) {
  fetch('/fanspeed?value=' + percent);
}

setInterval(refresh, 2000);
refresh();
</script>
</body>
</html>
)rawliteral";

// ============================================================
//  WEB SERVER HANDLERS
// ============================================================

void handleRoot() { server.send_P(200, "text/html", INDEX_HTML); }

void handleData() {
  char buf[480];
  snprintf(buf, sizeof(buf),
           "{"
           "\"temperature\":%.1f,"
           "\"humidity\":%.1f,"
           "\"ph\":%.2f,"
           "\"tds\":%.0f,"
           "\"soilPercent\":%d,"
           "\"waterPercent\":%d,"
           "\"fanAutoMode\":%s,"
           "\"fanTargetPWM\":%d,"
           "\"fanCurrentPWM\":%d,"
           "\"humidMode\":%d,"
           "\"growlight1On\":%s,"
           "\"growlight2On\":%s"
           "}",
           state.temperature, state.humidity, state.phValue, state.tdsValue,
           state.soilPercent, state.waterPercent,
           state.fanAutoMode ? "true" : "false", state.fanTargetPWM,
           state.fanCurrentPWM, state.humidMode,
           state.growlight1On ? "true" : "false",
           state.growlight2On ? "true" : "false");
  server.send(200, "application/json", buf);
}

void handleHumid() {
  if (server.hasArg("mode")) {
    int mode = constrain(server.arg("mode").toInt(), 0, 2);
    setHumidMode(mode);
  }
  server.send(200, "text/plain", "OK");
}

void handleGrowlight() {
  if (server.hasArg("light") && server.hasArg("state")) {
    int lightNum = server.arg("light").toInt();
    bool on = server.arg("state").toInt() == 1;

    if (lightNum == 1) {
      state.growlight1On = on;
      digitalWrite(RELAY_GROW1, on ? LOW : HIGH);
    } else if (lightNum == 2) {
      state.growlight2On = on;
      digitalWrite(RELAY_GROW2, on ? LOW : HIGH);
    }
  }
  server.send(200, "text/plain", "OK");
}

void handleFanMode() {
  if (server.hasArg("auto")) {
    state.fanAutoMode = server.arg("auto").toInt() == 1;
  }
  server.send(200, "text/plain", "OK");
}

void handleFanSpeed() {
  if (!state.fanAutoMode && server.hasArg("value")) {
    int percent = constrain(server.arg("value").toInt(), 0, 100);
    state.fanTargetPWM = map(percent, 0, 100, 0, 255);
  }
  server.send(200, "text/plain", "OK");
}

void handleNotFound() { server.send(404, "text/plain", "Not found"); }

// ============================================================
//  MQTT FUNCTIONS
// ============================================================

void mqttCallback(char *topic, byte *payload, unsigned int length) {
  String topicStr = String(topic);

  if (topicStr != TOPIC_CONTROLS)
    return;

  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err) {
    Serial.print("MQTT JSON parse failed: ");
    Serial.println(err.c_str());
    return;
  }

  if (doc.containsKey("fanAutoMode")) {
    state.fanAutoMode = doc["fanAutoMode"].as<bool>();
  }
  if (doc.containsKey("fanSpeed") && !state.fanAutoMode) {
    int percent = constrain(doc["fanSpeed"].as<int>(), 0, 100);
    state.fanTargetPWM = map(percent, 0, 100, 0, 255);
  }
  if (doc.containsKey("humidMode")) {
    int mode = constrain(doc["humidMode"].as<int>(), 0, 2);
    setHumidMode(mode);
  }
  if (doc.containsKey("growlight1On")) {
    bool on = doc["growlight1On"].as<bool>();
    state.growlight1On = on;
    digitalWrite(RELAY_GROW1, on ? LOW : HIGH);
  }
  if (doc.containsKey("growlight2On")) {
    bool on = doc["growlight2On"].as<bool>();
    state.growlight2On = on;
    digitalWrite(RELAY_GROW2, on ? LOW : HIGH);
  }

  publishControlsAck(true);
}

void publishSensors() {
  StaticJsonDocument<256> doc;
  doc["temp"] = round(state.temperature * 10) / 10.0;
  doc["humidity"] = round(state.humidity * 10) / 10.0;
  doc["ph"] = round(state.phValue * 100) / 100.0;
  doc["tds"] = (int)state.tdsValue;
  doc["soilMoisture"] = state.soilPercent;
  doc["waterLevel"] = state.waterPercent;

  char buf[256];
  size_t n = serializeJson(doc, buf);
  mqttClient.publish(TOPIC_SENSORS.c_str(), (const uint8_t *)buf, n, false);
}

void publishControlsAck(bool force) {
  bool changed = force || lastAckFanPWM != state.fanTargetPWM ||
                 lastAckHumidMode != state.humidMode ||
                 lastAckGrow1 != state.growlight1On ||
                 lastAckGrow2 != state.growlight2On;

  if (!changed)
    return;

  StaticJsonDocument<256> doc;
  doc["fanAutoMode"] = state.fanAutoMode;
  doc["fanSpeed"] = (int)((state.fanTargetPWM / 255.0) * 100);
  doc["humidMode"] = state.humidMode;
  doc["growlight1On"] = state.growlight1On;
  doc["growlight2On"] = state.growlight2On;

  char buf[256];
  size_t n = serializeJson(doc, buf);
  mqttClient.publish(TOPIC_CONTROLS_ACK.c_str(), (const uint8_t *)buf, n,
                     false);

  lastAckFanPWM = state.fanTargetPWM;
  lastAckHumidMode = state.humidMode;
  lastAckGrow1 = state.growlight1On;
  lastAckGrow2 = state.growlight2On;
}

bool mqttConnectOnce() {
  Serial.print("Connecting to MQTT broker... ");

  bool ok = mqttClient.connect(DEVICE_ID, MQTT_USER, MQTT_PASS,
                               TOPIC_STATUS.c_str(), 1, true, "offline");

  if (ok) {
    Serial.println("connected.");
    mqttClient.publish(TOPIC_STATUS.c_str(), "online", true);
    mqttClient.subscribe(TOPIC_CONTROLS.c_str());
    publishControlsAck(true);
    mqttReconnectBackoff = 1000;
  } else {
    Serial.print("failed, rc=");
    Serial.println(mqttClient.state());
  }
  return ok;
}

void mqttReconnectWithBackoff() {
  unsigned long now = millis();
  if (now - lastMqttReconnectAttempt < mqttReconnectBackoff)
    return;

  lastMqttReconnectAttempt = now;

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi down, skipping MQTT reconnect attempt.");
    return;
  }

  if (!mqttConnectOnce()) {
    mqttReconnectBackoff = min(mqttReconnectBackoff * 2, MQTT_BACKOFF_MAX);
  }
}

void setupMqttTopics() {
  TOPIC_SENSORS = String("aquagrow/") + DEVICE_ID + "/sensors";
  TOPIC_STATUS = String("aquagrow/") + DEVICE_ID + "/status";
  TOPIC_CONTROLS = String("aquagrow/") + DEVICE_ID + "/controls";
  TOPIC_CONTROLS_ACK = String("aquagrow/") + DEVICE_ID + "/controls/ack";
}

void setupMqtt() {
  setupMqttTopics();
  secureClient.setInsecure();
  mqttClient.setServer(MQTT_HOST, MQTT_PORT);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(384);
  mqttConnectOnce();
}

void handleMqttLoop() {
  if (!mqttClient.connected()) {
    mqttReconnectWithBackoff();
    return;
  }
  mqttClient.loop();

  unsigned long now = millis();
  if (now - lastMqttPublishTime >= MQTT_PUBLISH_INTERVAL) {
    lastMqttPublishTime = now;
    publishSensors();
  }

  publishControlsAck(false);
}

// ============================================================
//  SETUP
// ============================================================

void setup() {
  pinMode(HUMID_PIN, OUTPUT);
  digitalWrite(HUMID_PIN, LOW);

  Serial.begin(115200);
  delay(500);

  pinMode(RELAY_GROW1, OUTPUT);
  digitalWrite(RELAY_GROW1, HIGH);

  pinMode(RELAY_GROW2, OUTPUT);
  digitalWrite(RELAY_GROW2, HIGH);

  ledcAttach(FAN_PWM_PIN, FAN_LEDC_FREQ, FAN_LEDC_RES);
  ledcWrite(FAN_PWM_PIN, 0);

  dht.begin();

  Wire.begin(21, 22);
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Aeroponics IoT");
  lcd.setCursor(0, 1);
  lcd.print("Starting...");

  Serial.print("Connecting to WiFi");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("Connected! IP address: ");
  Serial.println(WiFi.localIP());

  if (MDNS.begin(MDNS_NAME)) {
    Serial.print("Dashboard also available at: http://");
    Serial.print(MDNS_NAME);
    Serial.println(".local");
  }

  server.on("/", handleRoot);
  server.on("/data", handleData);
  server.on("/humid", handleHumid);
  server.on("/growlight", handleGrowlight);
  server.on("/fanmode", handleFanMode);
  server.on("/fanspeed", handleFanSpeed);
  server.onNotFound(handleNotFound);
  server.begin();
  Serial.println("Web server started.");

  setupMqtt();
}

// ============================================================
//  MAIN LOOP
// ============================================================

void loop() {
  server.handleClient();
  handleMqttLoop();

  unsigned long now = millis();

  if (now - lastFastReadTime >= 1000) {
    lastFastReadTime = now;
    readDHT22();
    readPH();
    readSoil();
    readWaterLevel();
    computeFanTargetFromTemp();
  }

  if (now - lastTdsReadTime >= 5000) {
    lastTdsReadTime = now;
    readTDS();
  }

  if (now - lastFanRampTime >= FAN_RAMP_MS) {
    lastFanRampTime = now;
    rampFanTowardTarget();
  }

  if (now - lastLcdTime >= 3000) {
    lastLcdTime = now;
    updateLCD();
  }
}
