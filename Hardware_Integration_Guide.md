# AquaGrow - ESP32 Hardware Integration Guide

## Overview
This document outlines the cloud architecture and data structures required for the ESP32 to communicate with the AquaGrow React Native application. The system uses **Firebase Realtime Database** for real-time, two-way synchronization.

## Firebase Configuration
* **Database URL:** `[INSERT_YOUR_FIREBASE_DATABASE_URL_HERE]`
* **Authentication:** The ESP32 must be authenticated to read/write. (Use a dedicated hardware email/password account or Firebase Custom Tokens depending on your C++ library setup).
* **Target User ID (UID):** Ensure the ESP32 is writing to the specific user's folder. For initial testing, the UID is: `ig8nzRKqs7P9Tjwb7pq3vMHUOMM2`

---

## 1. What the ESP32 SENDS (Sensor Data)
The hardware is responsible for reading physical sensors and pushing the data to the cloud.

* **Database Path:** `users/{UID}/sensors`
* **Update Frequency:** Recommended every 5 to 10 seconds.
* **Method:** `UPDATE` (Do not use `SET/PUT` on the whole user object, only update the sensors node).

**Expected JSON Payload:**
```json
{
  "temp": 24.5,
  "ph": 6.2,
  "humidity": 55,
  "tds": 850
}

What the ESP32 RECEIVES (Control Commands)
The hardware must listen for commands triggered by the user in the mobile app (e.g., turning on pumps or lights).

Database Path: users/{UID}/controls

Method: Set up a real-time listener (stream) on this node.

Expected JSON Payload:

JSON
{
  "aiEnabled": false,
  "lightEnabled": true,
  "pumpEnabled": false
}
Hardware Action: When a value changes to true, the ESP32 should actuate the corresponding relay.

Two-Way Sync: If the ESP32 turns on the pump automatically (due to its own logic or AI), it MUST update pumpEnabled: true in Firebase so the mobile app's toggle switch flips to match.


History Logging (Handled by App)
You do not need to program the ESP32 to log history. The mobile app automatically listens to the sensors node and saves historical timestamps to users/{UID}/history/ for future AI training. Just keep the live sensors updating!