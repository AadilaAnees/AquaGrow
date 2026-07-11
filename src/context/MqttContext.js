/**
 * MqttContext.js – AquaGrow MQTT React Context
 * =============================================
 * Wraps useMqttConnection in a React Context so any screen in the app
 * can access MQTT state without prop-drilling through every navigator level.
 *
 * Setup (already done in App.js):
 *   <MqttProvider>
 *     <NavigationContainer>...</NavigationContainer>
 *   </MqttProvider>
 *
 * Usage in any screen:
 *   import { useMqtt } from '../context/MqttContext';
 *   const { sensorData, deviceStatus, controlState, mqttStatus, publishControl } = useMqtt();
 */

import React, { createContext, useContext } from 'react';
import useMqttConnection from '../hooks/useMqttConnection';

// ── Create the context with sensible defaults (shown while context isn't ready) ──
const MqttContext = createContext({
  sensorData:     { temp: null, humidity: null, ph: null, tds: null, soilMoisture: null, waterLevel: null },
  deviceStatus:   'unknown',
  controlState:   { fanAutoMode: true, fanSpeed: 0, humidMode: 0, growlight1On: false, growlight2On: false },
  mqttStatus:     'connecting',
  publishControl: () => {},
});

/**
 * MqttProvider
 * Wrap your app root with this so all screens share one MQTT connection.
 * The connection is created once when this component mounts and destroyed
 * when it unmounts (i.e., when the app closes).
 */
export function MqttProvider({ children }) {
  // useMqttConnection manages the actual mqtt.js client lifecycle
  const mqtt = useMqttConnection();

  return (
    <MqttContext.Provider value={mqtt}>
      {children}
    </MqttContext.Provider>
  );
}

/**
 * useMqtt – convenience hook for consuming MQTT context in any component.
 *
 * @returns {{
 *   sensorData:     object,
 *   deviceStatus:   'online'|'offline'|'unknown',
 *   controlState:   object,
 *   mqttStatus:     'connecting'|'connected'|'disconnected',
 *   publishControl: function
 * }}
 */
export function useMqtt() {
  return useContext(MqttContext);
}
