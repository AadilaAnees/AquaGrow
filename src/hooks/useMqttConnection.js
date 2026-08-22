/**
 * useMqttConnection.js – AquaGrow MQTT Custom Hook
 * ==================================================
 * Manages the entire lifecycle of the MQTT connection for the Expo app.
 *
 * WHY wss:// instead of mqtt://:
 *   Expo Go does not expose raw TCP sockets, so we cannot use the standard
 *   mqtt:// (port 1883) or mqtts:// (port 8883) protocols directly.
 *   Instead we use MQTT-over-WebSockets (wss://, port 8884) which is
 *   supported natively in JavaScript via the browser/Expo WebSocket API.
 *
 * Usage:
 *   const { sensorData, deviceStatus, controlState, mqttStatus, publishControl }
 *     = useMqttConnection();
 *
 * Topic Map:
 *   SUBSCRIBE  aquagrow/{deviceId}/sensors      → sensorData
 *   SUBSCRIBE  aquagrow/{deviceId}/status       → deviceStatus
 *   SUBSCRIBE  aquagrow/{deviceId}/controls/ack → controlState
 *   PUBLISH    aquagrow/{deviceId}/controls     ← publishControl(payload)
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import mqtt from 'mqtt';
import * as Notifications from 'expo-notifications';
import { ref as dbRef, query, orderByChild, limitToLast, get } from 'firebase/database';
import { auth, database } from '../firebaseConfig';
import { MQTT_CONFIG, buildTopics } from '../mqttConfig';

// ─────────────────────────────────────────────
// Default / initial state shapes
// ─────────────────────────────────────────────
const DEFAULT_SENSOR_DATA = {
  temp: null,
  humidity: null,
  ph: null,
  tds: null,
  soilMoisture: null,
  waterLevel: null,
};

const DEFAULT_CONTROL_STATE = {
  // ── Field names MUST match the Arduino firmware exactly ──
  fanAutoMode:   true,   // true = auto (temp-driven), false = manual
  fanSpeed:      0,      // 0-100 %; only applied when fanAutoMode = false
  humidMode:     0,      // 0=off | 1=steady mist | 2=pulsed mist
  growlight1On:  false,  // Grow Light 1 relay
  growlight2On:  false,  // Grow Light 2 relay
};

// ─────────────────────────────────────────────
// Fallback thresholds (Sweet Basil defaults)
// used when no pod is found in Firebase.
// ─────────────────────────────────────────────
const FALLBACK_THRESHOLDS = {
  phMin:         5.5,
  phMax:         6.5,
  tdsMin:        800,
  tdsMax:        1200,
  tempMin:       18,
  tempMax:       25,
  waterLevelMin: 20,
};

// ─────────────────────────────────────────────
// Helper: fire a local push notification
// ─────────────────────────────────────────────
async function sendAlert(title, body) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default', channelId: 'aquagrow-alerts' },
      trigger: null, // deliver immediately
    });
  } catch (e) {
    console.warn('[Notifications] Failed to schedule:', e.message);
  }
}

// ─────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────
export default function useMqttConnection() {
  // ── Connection status ──
  // 'connecting' | 'connected' | 'disconnected'
  const [mqttStatus, setMqttStatus] = useState('connecting');

  // ── Live sensor data from ESP32 ──
  const [sensorData, setSensorData] = useState(DEFAULT_SENSOR_DATA);

  // ── Device online/offline presence (from retained LWT) ──
  // 'online' | 'offline' | 'unknown'
  const [deviceStatus, setDeviceStatus] = useState('unknown');

  // ── Confirmed actuator state (from controls/ack retained message) ──
  const [controlState, setControlState] = useState(DEFAULT_CONTROL_STATE);

  // Keep a stable reference to the mqtt client so event handlers
  // can access it without stale closures
  const clientRef = useRef(null);

  // Build topic strings once using the configured deviceId
  const topics = buildTopics(MQTT_CONFIG.deviceId);

  // ─────────────────────────────────────────────
  // Threshold ref – updated once from Firebase,
  // read inside the MQTT message handler without
  // triggering re-renders.
  // ─────────────────────────────────────────────
  const thresholdsRef = useRef(FALLBACK_THRESHOLDS);

  // ─────────────────────────────────────────────
  // Notification-sent flags – one flag per sensor.
  // Using a ref (not state) so toggling them never
  // causes a re-render / hook re-run.
  //   false = "normal, haven't notified"
  //   true  = "already notified, sensor is out of bounds"
  // ─────────────────────────────────────────────
  const notifiedRef = useRef({
    ph:         false,
    tds:        false,
    waterLevel: false,
  });

  // ─────────────────────────────────────────────
  // Load thresholds from Firebase (most-recently
  // planted pod wins). Falls back to FALLBACK_THRESHOLDS.
  // ─────────────────────────────────────────────
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      console.log('[Thresholds] No authenticated user – using fallback thresholds.');
      return;
    }

    const podsRef = query(
      dbRef(database, `users/${user.uid}/pods`),
      orderByChild('plantedAt'),
      limitToLast(1),
    );

    get(podsRef)
      .then((snapshot) => {
        if (!snapshot.exists()) {
          console.log('[Thresholds] No pods found – using fallback thresholds.');
          return;
        }
        // snapshot is { podKey: podData } for the single most-recent pod
        const pods = snapshot.val();
        const latestPod = Object.values(pods)[0];

        if (latestPod?.thresholds) {
          thresholdsRef.current = latestPod.thresholds;
          console.log('[Thresholds] Loaded from Firebase:', latestPod.thresholds);
        } else {
          console.log('[Thresholds] Pod has no thresholds field – using fallback.');
        }
      })
      .catch((err) => {
        console.warn('[Thresholds] Firebase read error:', err.message);
      });
  // We intentionally run this once on mount. If the user re-opens the app
  // after adding a pod, the hook remounts and picks up the new thresholds.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─────────────────────────────────────────────
  // Connect on mount, disconnect on unmount
  // ─────────────────────────────────────────────
  useEffect(() => {
    // Generate a unique client ID to avoid broker conflicts
    const uniqueId = `${MQTT_CONFIG.options.clientIdPrefix}${Math.random()
      .toString(16)
      .slice(2, 8)}`;

    console.log(`[MQTT] Connecting as ${uniqueId} to ${MQTT_CONFIG.brokerUrl}`);
    setMqttStatus('connecting');

    // ── Create MQTT client ──
    const client = mqtt.connect(MQTT_CONFIG.brokerUrl, {
      ...MQTT_CONFIG.options,
      clientId: uniqueId,
      username: MQTT_CONFIG.username,
      password: MQTT_CONFIG.password,
    });

    clientRef.current = client;

    // ── Event: Connected ──
    client.on('connect', () => {
      console.log('[MQTT] Connected to broker');
      setMqttStatus('connected');

      // Subscribe to all three topics
      const subscribeTopics = [
        topics.sensors,
        topics.status,
        topics.controlsAck,
      ];

      client.subscribe(subscribeTopics, { qos: 1 }, (err) => {
        if (err) {
          console.error('[MQTT] Subscribe error:', err.message);
        } else {
          console.log('[MQTT] Subscribed to:', subscribeTopics.join(', '));
        }
      });
    });

    // ── Helper: Resilient JSON Parser ──
    // On Windows, mosquitto_pub passed through PowerShell single-quotes can
    // produce two common malformed payloads that strict JSON.parse rejects:
    //   1. Wrapping single quotes:  '{"temp":24.5}'
    //   2. Unquoted keys:           {temp:24.5,humidity:55}
    // This function silently repairs both before parsing.
    const safeParseJson = (raw) => {
      // First attempt: parse as-is (valid JSON from ESP32 or HiveMQ test client)
      try {
        return JSON.parse(raw);
      } catch (_) { /* fall through to repairs */ }

      // Repair 1: strip any wrapping single quotes PowerShell may have added
      let sanitized = raw.trim().replace(/^'(.*)'$/s, '$1');

      // Repair 2: quote any unquoted object keys
      // Matches:  { temp: 24.5 }  →  { "temp": 24.5 }
      sanitized = sanitized.replace(
        /([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g,
        '$1"$2":'
      );

      try {
        return JSON.parse(sanitized);
      } catch (e) {
        // Still invalid — caller decides what to do
        return null;
      }
    };

    // ─────────────────────────────────────────────
    // checkThresholds – compare a fresh sensor
    // reading against the active pod's thresholds
    // and fire a rate-limited local notification.
    // ─────────────────────────────────────────────
    const checkThresholds = (parsed) => {
      const t   = thresholdsRef.current;
      const n   = notifiedRef.current;

      // ── pH ──
      if (parsed.ph !== undefined && parsed.ph !== null) {
        const ph = parseFloat(parsed.ph);
        if (!isNaN(ph)) {
          if (ph < t.phMin || ph > t.phMax) {
            if (!n.ph) {
              n.ph = true;
              const dir = ph < t.phMin ? `too low (${ph})` : `too high (${ph})`;
              sendAlert(
                '⚠️ pH Alert',
                `Your pod's pH is ${dir}. Ideal range: ${t.phMin} – ${t.phMax}.`
              );
            }
          } else {
            // Back in range — reset flag so we notify again if it goes OOB later
            n.ph = false;
          }
        }
      }

      // ── TDS ──
      if (parsed.tds !== undefined && parsed.tds !== null) {
        const tds = parseFloat(parsed.tds);
        if (!isNaN(tds)) {
          if (tds < t.tdsMin || tds > t.tdsMax) {
            if (!n.tds) {
              n.tds = true;
              const dir = tds < t.tdsMin ? `too low (${tds} ppm)` : `too high (${tds} ppm)`;
              sendAlert(
                '⚠️ TDS Alert',
                `Nutrient concentration is ${dir}. Ideal range: ${t.tdsMin} – ${t.tdsMax} ppm.`
              );
            }
          } else {
            n.tds = false;
          }
        }
      }

      // ── Water Level ──
      if (parsed.waterLevel !== undefined && parsed.waterLevel !== null) {
        const wl = parseFloat(parsed.waterLevel);
        if (!isNaN(wl)) {
          if (wl < t.waterLevelMin) {
            if (!n.waterLevel) {
              n.waterLevel = true;
              sendAlert(
                '💧 Low Water Alert',
                `Water level is at ${wl}% – below the minimum of ${t.waterLevelMin}%. Please refill.`
              );
            }
          } else {
            n.waterLevel = false;
          }
        }
      }
    };

    // ── Event: Message received ──
    client.on('message', (topic, messageBuffer) => {
      const raw = messageBuffer.toString();
      // Debug: log every message so we can confirm data is flowing from the broker
      console.log(`[MQTT] ▶ message  topic="${topic}"  payload="${raw}"`);

      // ── sensors → update sensorData state ──
      if (topic === topics.sensors) {
        const parsed = safeParseJson(raw);
        if (parsed) {
          setSensorData((prev) => ({ ...prev, ...parsed }));
          console.log('[MQTT] Sensor data updated:', parsed);

          // Check sensor values against the active pod's thresholds
          checkThresholds(parsed);
        } else {
          console.warn('[MQTT] Could not parse sensor payload:', raw);
        }
        return;
      }

      // ── status → update deviceStatus state ──
      if (topic === topics.status) {
        // Payload is a plain string: "online" or "offline"
        const status = raw.trim().replace(/^'|'$/g, '').toLowerCase();
        if (status === 'online' || status === 'offline') {
          setDeviceStatus(status);
          console.log(`[MQTT] Device is now: ${status}`);
        }
        return;
      }

      // ── controls/ack → update controlState state ──
      if (topic === topics.controlsAck) {
        const parsed = safeParseJson(raw);
        if (parsed) {
          setControlState((prev) => ({ ...prev, ...parsed }));
          console.log('[MQTT] Control ack received:', parsed);
        } else {
          console.warn('[MQTT] Could not parse controls/ack payload:', raw);
        }
        return;
      }
    });

    // ── Event: Reconnecting ──
    client.on('reconnect', () => {
      console.log('[MQTT] Reconnecting…');
      setMqttStatus('connecting');
    });

    // ── Event: Disconnected ──
    client.on('close', () => {
      console.log('[MQTT] Connection closed');
      setMqttStatus('disconnected');
    });

    // ── Event: Offline (network gone) ──
    client.on('offline', () => {
      console.log('[MQTT] Client offline (no network)');
      setMqttStatus('disconnected');
    });

    // ── Event: Error ──
    client.on('error', (err) => {
      console.error('[MQTT] Error:', err.message);
      // mqtt.js handles reconnection automatically; we just update UI state
      setMqttStatus('disconnected');
    });

    // ── Cleanup: disconnect when component unmounts ──
    return () => {
      console.log('[MQTT] Cleaning up – disconnecting');
      client.end(/*force=*/false);
      clientRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount only

  // ─────────────────────────────────────────────
  // publishControl – send a control command to ESP32
  // ─────────────────────────────────────────────
  /**
   * Publish a control command to aquagrow/{deviceId}/controls.
   * The ESP32 will parse it, actuate relays, then publish back to controls/ack
   * which updates the controlState in this hook.
   *
   * @param {object} payload  Partial or full control object, e.g.:
   *   { fanEnabled: true, fanSpeed: 70, humidifierMode: 'auto', lightEnabled: false }
   */
  const publishControl = useCallback(
    (payload) => {
      const client = clientRef.current;
      if (!client || !client.connected) {
        console.warn('[MQTT] Cannot publish – not connected');
        return;
      }

      // Merge the incoming partial payload with the current confirmed state
      // so we always send a complete JSON object to the ESP32
      const fullPayload = { ...controlState, ...payload };
      const message = JSON.stringify(fullPayload);

      client.publish(topics.controls, message, { qos: 1, retain: false }, (err) => {
        if (err) {
          console.error('[MQTT] Publish control error:', err.message);
        } else {
          console.log('[MQTT] Control published:', message);
        }
      });
    },
    // Re-create if controlState changes so we always merge against latest confirmed state
    [controlState, topics.controls]
  );

  // ─────────────────────────────────────────────
  // Return public API
  // ─────────────────────────────────────────────
  return {
    /** Live sensor readings from the ESP32 */
    sensorData,

    /** 'online' | 'offline' | 'unknown' – ESP32 presence via LWT */
    deviceStatus,

    /** Confirmed actuator state from controls/ack (not optimistic) */
    controlState,

    /** 'connecting' | 'connected' | 'disconnected' – broker link status */
    mqttStatus,

    /** Send a control command to the ESP32 */
    publishControl,
  };
}
