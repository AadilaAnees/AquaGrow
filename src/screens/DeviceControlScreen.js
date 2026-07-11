/**
 * DeviceControlScreen.js – AquaGrow Device Control Panel
 * ========================================================
 * Control schema MATCHES the Arduino firmware exactly:
 *
 *  Fan:         fanAutoMode (true=auto/temp-driven, false=manual)
 *               fanSpeed    (0-100%, only used when fanAutoMode=false)
 *  Humidifier:  humidMode   (0=Off | 1=Steady mist | 2=Pulsed mist)
 *  Grow Light 1: growlight1On (bool)
 *  Grow Light 2: growlight2On (bool)
 *
 * Commands are published to aquagrow/{deviceId}/controls.
 * The Arduino acks to aquagrow/{deviceId}/controls/ack which updates
 * controlState here — so toggles always reflect confirmed hardware state.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';

import { useMqtt } from '../context/MqttContext';

// ─────────────────────────────────────────────
// Small sub-components
// ─────────────────────────────────────────────

/** Pill showing MQTT connection status */
function StatusPill({ mqttStatus, deviceStatus }) {
  const isConnected    = mqttStatus === 'connected';
  const isDeviceOnline = deviceStatus === 'online';

  let label, color, iconName;

  if (!isConnected) {
    label    = mqttStatus === 'connecting' ? 'Connecting…' : 'Disconnected';
    color    = mqttStatus === 'connecting' ? '#F59E0B' : '#EF4444';
    iconName = 'sync-outline';
  } else if (!isDeviceOnline) {
    label    = deviceStatus === 'offline' ? 'Device Offline' : 'Broker Connected';
    color    = deviceStatus === 'offline' ? '#EF4444' : '#3B82F6';
    iconName = 'hardware-chip-outline';
  } else {
    label    = 'Device Online';
    color    = '#22C55E';
    iconName = 'hardware-chip-outline';
  }

  return (
    <View style={[styles.statusPill, { backgroundColor: color + '20', borderColor: color }]}>
      <Ionicons name={iconName} size={12} color={color} />
      <Text style={[styles.statusPillText, { color }]}>{label}</Text>
    </View>
  );
}

/** One live sensor reading tile */
function SensorTile({ icon, label, value, unit, color = '#1C1C1E' }) {
  return (
    <View style={styles.sensorTile}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={styles.sensorTileValue}>
        {value !== null && value !== undefined ? `${value}${unit}` : '––'}
      </Text>
      <Text style={styles.sensorTileLabel}>{label}</Text>
    </View>
  );
}

/** Control card container */
function ControlCard({ title, icon, children }) {
  return (
    <View style={styles.controlCard}>
      <View style={styles.controlCardHeader}>
        <Ionicons name={icon} size={22} color="#1C1C1E" />
        <Text style={styles.controlCardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

/** 3-button selector used for humidifier mode */
function ModeSelector({ modes, activeIndex, onSelect, disabled }) {
  return (
    <View style={styles.modeRow}>
      {modes.map((label, i) => (
        <TouchableOpacity
          key={i}
          style={[
            styles.modeBtn,
            activeIndex === i && styles.modeBtnActive,
            disabled && styles.modeBtnDisabled,
          ]}
          onPress={() => !disabled && onSelect(i)}
          activeOpacity={disabled ? 1 : 0.75}
        >
          <Text style={[styles.modeBtnText, activeIndex === i && styles.modeBtnTextActive]}>
            {label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ─────────────────────────────────────────────
// Main Screen
// ─────────────────────────────────────────────
export default function DeviceControlScreen({ navigation }) {
  const { sensorData, deviceStatus, controlState, mqttStatus, publishControl } = useMqtt();

  // Local slider value for smooth drag — publish only on release
  const [localFanSpeed, setLocalFanSpeed] = useState(controlState.fanSpeed ?? 0);

  // Sync local slider when hardware ack arrives
  React.useEffect(() => {
    setLocalFanSpeed(controlState.fanSpeed ?? 0);
  }, [controlState.fanSpeed]);

  const isReady = mqttStatus === 'connected';

  // ── Handlers ──

  // Fan: toggle between auto (temp-driven) and manual
  const handleFanAutoToggle = (value) => {
    publishControl({ fanAutoMode: value });
  };

  // Fan: speed only applied when in manual mode
  const handleFanSpeedRelease = (value) => {
    publishControl({ fanSpeed: Math.round(value) });
  };

  // Humidifier: 0=Off, 1=Steady, 2=Pulsed
  const handleHumidMode = (mode) => {
    publishControl({ humidMode: mode });
  };

  // Grow lights — two independent relays
  const handleGrow1 = (value) => publishControl({ growlight1On: value });
  const handleGrow2 = (value) => publishControl({ growlight2On: value });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── HEADER ── */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#1C1C1E" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Device Control</Text>
          <StatusPill mqttStatus={mqttStatus} deviceStatus={deviceStatus} />
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* ── CONNECTING BANNER ── */}
      {!isReady && (
        <View style={styles.connectingBanner}>
          <ActivityIndicator size="small" color="#F59E0B" />
          <Text style={styles.connectingText}>
            {mqttStatus === 'connecting'
              ? 'Establishing MQTT connection…'
              : 'MQTT disconnected – controls disabled'}
          </Text>
        </View>
      )}

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* ── LIVE SENSOR STRIP ── */}
        <Text style={styles.sectionTitle}>Live Readings</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.sensorRow}
          contentContainerStyle={{ paddingHorizontal: 2 }}
        >
          <SensorTile icon="thermometer-outline"  label="TEMP"      value={sensorData.temp}         unit="°C"   color="#EF4444" />
          <SensorTile icon="water-outline"         label="HUMIDITY"  value={sensorData.humidity}     unit="%"    color="#3B82F6" />
          <SensorTile icon="flask-outline"         label="PH"        value={sensorData.ph}           unit=""     color="#8B5CF6" />
          <SensorTile icon="speedometer-outline"   label="TDS"       value={sensorData.tds}          unit=" ppm" color="#10B981" />
          <SensorTile icon="leaf-outline"          label="SOIL"      value={sensorData.soilMoisture} unit="%"    color="#84CC16" />
          <SensorTile icon="water"                 label="WATER LVL" value={sensorData.waterLevel}   unit="%"    color="#06B6D4" />
        </ScrollView>

        {/* ── CONTROLS ── */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Actuator Controls</Text>

        <View style={[styles.controlsWrapper, !isReady && styles.disabledOverlay]}>

          {/* ── FAN CONTROL ── */}
          <ControlCard title="Fan" icon="aperture-outline">
            {/* Auto / Manual toggle */}
            <View style={styles.controlRow}>
              <View>
                <Text style={styles.controlLabel}>Mode</Text>
                <Text style={styles.controlSubLabel}>
                  {controlState.fanAutoMode
                    ? 'Auto — follows temperature'
                    : 'Manual — fixed speed'}
                </Text>
              </View>
              <View style={styles.modePill}>
                <TouchableOpacity
                  style={[styles.pillBtn, controlState.fanAutoMode && styles.pillBtnActive]}
                  onPress={() => handleFanAutoToggle(true)}
                  disabled={!isReady}
                >
                  <Text style={[styles.pillBtnText, controlState.fanAutoMode && styles.pillBtnTextActive]}>Auto</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pillBtn, !controlState.fanAutoMode && styles.pillBtnActive]}
                  onPress={() => handleFanAutoToggle(false)}
                  disabled={!isReady}
                >
                  <Text style={[styles.pillBtnText, !controlState.fanAutoMode && styles.pillBtnTextActive]}>Manual</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Speed slider — only active in manual mode */}
            <View style={[styles.sliderSection, controlState.fanAutoMode && { opacity: 0.4 }]}>
              <View style={styles.sliderHeaderRow}>
                <Text style={styles.controlLabel}>Speed</Text>
                <Text style={styles.speedValue}>{localFanSpeed}%</Text>
              </View>
              <Slider
                style={styles.slider}
                minimumValue={0}
                maximumValue={100}
                step={1}
                value={localFanSpeed}
                onValueChange={setLocalFanSpeed}
                onSlidingComplete={handleFanSpeedRelease}
                minimumTrackTintColor="#84CC16"
                maximumTrackTintColor="#E5E5EA"
                thumbTintColor="#1C1C1E"
                disabled={!isReady || controlState.fanAutoMode}
              />
              <View style={styles.sliderLabels}>
                <Text style={styles.sliderLabelText}>0%</Text>
                <Text style={styles.sliderLabelText}>50%</Text>
                <Text style={styles.sliderLabelText}>100%</Text>
              </View>
            </View>
          </ControlCard>

          {/* ── HUMIDIFIER CONTROL ── */}
          <ControlCard title="Humidifier" icon="water-outline">
            <Text style={styles.controlLabel}>Mode</Text>
            <ModeSelector
              modes={['Off', 'Steady', 'Pulsed']}
              activeIndex={controlState.humidMode ?? 0}
              onSelect={handleHumidMode}
              disabled={!isReady}
            />
            <View style={styles.infoRow}>
              <Ionicons name="information-circle-outline" size={14} color="#8E8E93" />
              <Text style={styles.infoText}>
                Steady = continuous mist. Pulsed = intermittent bursts. Both bypass the humidifier's physical button via GPIO27.
              </Text>
            </View>
          </ControlCard>

          {/* ── GROW LIGHTS ── */}
          <ControlCard title="Grow Lights" icon="sunny-outline">
            {/* Light 1 */}
            <View style={styles.controlRow}>
              <View>
                <Text style={styles.controlLabel}>Grow Light 1</Text>
                <Text style={styles.controlSubLabel}>
                  {controlState.growlight1On ? 'On – Relay Closed' : 'Off – Relay Open'}
                </Text>
              </View>
              <Switch
                value={!!controlState.growlight1On}
                onValueChange={handleGrow1}
                trackColor={{ false: '#E5E5EA', true: '#FBBF24' }}
                thumbColor={controlState.growlight1On ? '#1C1C1E' : '#FFF'}
                disabled={!isReady}
              />
            </View>

            <View style={styles.divider} />

            {/* Light 2 */}
            <View style={styles.controlRow}>
              <View>
                <Text style={styles.controlLabel}>Grow Light 2</Text>
                <Text style={styles.controlSubLabel}>
                  {controlState.growlight2On ? 'On – Relay Closed' : 'Off – Relay Open'}
                </Text>
              </View>
              <Switch
                value={!!controlState.growlight2On}
                onValueChange={handleGrow2}
                trackColor={{ false: '#E5E5EA', true: '#FBBF24' }}
                thumbColor={controlState.growlight2On ? '#1C1C1E' : '#FFF'}
                disabled={!isReady}
              />
            </View>
          </ControlCard>

        </View>{/* end controlsWrapper */}

        {/* ── FOOTER NOTE ── */}
        <View style={styles.footerNote}>
          <Ionicons name="checkmark-circle-outline" size={14} color="#8E8E93" />
          <Text style={styles.footerNoteText}>
            Toggle states reflect confirmed hardware acknowledgement from the ESP32, not optimistic local state.
          </Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

// ─────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  backButton: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#F2F2F7',
    justifyContent: 'center', alignItems: 'center',
  },
  headerCenter: { alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C1E', marginBottom: 4 },

  statusPill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 12, borderWidth: 1, gap: 4,
  },
  statusPillText: { fontSize: 11, fontWeight: '600' },

  connectingBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1, borderBottomColor: '#FDE68A',
    paddingHorizontal: 20, paddingVertical: 10, gap: 10,
  },
  connectingText: { fontSize: 13, color: '#92400E', fontWeight: '500', flex: 1 },

  scrollContent: { padding: 20, paddingBottom: 60 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C1E', marginBottom: 14 },

  sensorRow: { marginHorizontal: -2 },
  sensorTile: {
    width: 88, backgroundColor: '#FFF', borderRadius: 16,
    padding: 14, alignItems: 'center', marginRight: 10,
    borderWidth: 1, borderColor: '#F2F2F7',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04, shadowRadius: 6, elevation: 2,
  },
  sensorTileValue: { fontSize: 15, fontWeight: '800', color: '#1C1C1E', marginTop: 8, marginBottom: 2 },
  sensorTileLabel: { fontSize: 9, fontWeight: '700', color: '#8E8E93', letterSpacing: 0.5 },

  controlsWrapper: { gap: 16 },
  disabledOverlay: { opacity: 0.5 },

  controlCard: {
    backgroundColor: '#FFF', borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: '#F2F2F7',
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 3,
  },
  controlCardHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginBottom: 18, paddingBottom: 14,
    borderBottomWidth: 1, borderBottomColor: '#F2F2F7',
  },
  controlCardTitle: { fontSize: 16, fontWeight: '800', color: '#1C1C1E' },

  controlRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  controlLabel: { fontSize: 15, fontWeight: '700', color: '#1C1C1E' },
  controlSubLabel: { fontSize: 12, color: '#8E8E93', marginTop: 2, fontWeight: '500' },

  divider: { height: 1, backgroundColor: '#F2F2F7', marginVertical: 14 },

  // Auto/Manual pill buttons
  modePill: { flexDirection: 'row', backgroundColor: '#F2F2F7', borderRadius: 10, padding: 3, gap: 3 },
  pillBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  pillBtnActive: { backgroundColor: '#1C1C1E' },
  pillBtnText: { fontSize: 13, fontWeight: '700', color: '#8E8E93' },
  pillBtnTextActive: { color: '#FFF' },

  // 3-mode selector (humidifier)
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  modeBtn: {
    flex: 1, paddingVertical: 10,
    backgroundColor: '#F2F2F7', borderRadius: 12,
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: '#3B82F6' },
  modeBtnDisabled: { opacity: 0.5 },
  modeBtnText: { fontSize: 13, fontWeight: '700', color: '#8E8E93' },
  modeBtnTextActive: { color: '#FFF' },

  // Slider
  sliderSection: { marginTop: 18 },
  sliderHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  speedValue: { fontSize: 16, fontWeight: '800', color: '#84CC16' },
  slider: { width: '100%', height: 40 },
  sliderLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  sliderLabelText: { fontSize: 10, color: '#8E8E93', fontWeight: '600' },

  infoRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 6,
    marginTop: 14, backgroundColor: '#F8F9FA', borderRadius: 10, padding: 10,
  },
  infoText: { fontSize: 12, color: '#8E8E93', lineHeight: 17, flex: 1 },

  footerNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 24, paddingHorizontal: 4 },
  footerNoteText: { fontSize: 12, color: '#8E8E93', lineHeight: 17, flex: 1, fontStyle: 'italic' },
});
