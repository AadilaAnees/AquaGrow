/**
 * mqttConfig.js – AquaGrow MQTT Configuration
 * =============================================
 * Central place for all HiveMQ Cloud connection settings.
 *
 * ⚠️  CREDENTIALS NOTICE:
 *   The values below are hardcoded for local development / project demo only.
 *   For a production release, move them to environment variables:
 *     1. Install expo-constants:  npx expo install expo-constants
 *     2. Create an `.env` file in the project root (add .env to .gitignore!)
 *     3. Prefix variables with EXPO_PUBLIC_  (e.g. EXPO_PUBLIC_MQTT_BROKER)
 *     4. Access them via: import Constants from 'expo-constants';
 *        Constants.expoConfig.extra.mqttBroker  (after configuring app.json extra)
 *   See: https://docs.expo.dev/guides/environment-variables/
 */

export const MQTT_CONFIG = {
  /**
   * ⚠️ ENV → EXPO_PUBLIC_MQTT_BROKER_URL
   * Full wss:// URL for HiveMQ Cloud WebSocket endpoint.
   * Format: wss://<your-cluster>.s1.eu.hivemq.cloud:8884/mqtt
   * Found in: HiveMQ Cloud → Manage Cluster → Connection Settings
   */
  brokerUrl: 'wss://824c20b718d74f9ca559695bb0516e00.s1.eu.hivemq.cloud:8884/mqtt',

  /**
   * ⚠️ ENV → EXPO_PUBLIC_MQTT_USERNAME
   * The username you created in HiveMQ Cloud → Access Management
   */
  username: 'charithAqua',

  /**
   * ⚠️ ENV → EXPO_PUBLIC_MQTT_PASSWORD
   * The password for the above username
   */
  password: 'charithAqua123',

  /**
   * Device ID – must match DEVICE_ID in AquaGrow_ESP32.ino
   * All MQTT topics use: aquagrow/{deviceId}/...
   */
  deviceId: 'aquagrow-01',

  /**
   * MQTT client options passed to mqtt.connect()
   */
  options: {
    // Unique client ID per session prevents broker-side session conflicts
    // The random suffix is appended at connect time in useMqttConnection.js
    clientIdPrefix: 'aquagrow-app-',

    // Keep-alive ping interval (seconds)
    keepalive: 30,

    // Clean session: true means broker discards queued messages on reconnect
    clean: true,

    // How long to wait (ms) before attempting reconnect
    reconnectPeriod: 3000,

    // Connection timeout (ms)
    connectTimeout: 10000,

    // Use MQTT protocol version 4 (3.1.1) – broadest broker compatibility
    protocolVersion: 4,
  },
};

/**
 * Helper: Build topic strings for a given deviceId
 * Usage: const topics = buildTopics('pod_001')
 *        topics.sensors  → 'aquagrow/pod_001/sensors'
 */
export const buildTopics = (deviceId) => ({
  sensors:     `aquagrow/${deviceId}/sensors`,
  status:      `aquagrow/${deviceId}/status`,
  controls:    `aquagrow/${deviceId}/controls`,
  controlsAck: `aquagrow/${deviceId}/controls/ack`,
});