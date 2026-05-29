***

### App Feature Documentation

```markdown
# AquaGrow - App Architecture & Feature Documentation

## Overview
AquaGrow is a React Native mobile application powered by Firebase Auth and Realtime Database. It features real-time IoT synchronization, dynamic plant health algorithms, and a gamified user experience.

---

## 1. Welcome Screen (Auth & Onboarding)
* **Authentication:** Uses Firebase Email/Password authentication.
* **Profile Generation:** Upon account creation, automatically builds a scoped NoSQL profile in `users/{UID}`.
* **Signup Bonus:** Initializes new users with a default `100 XP`, the title `Novice Planter`, and a `0 Day Streak`.

## 2. Home Screen (Dashboard)
* **Dynamic Streak Logic:** * Compares current date to `lastLoginDate` (Unix timestamp).
  * If gap = 1 day: Increments streak +1.
  * If gap > 1 day: Resets streak to 1.
* **Dynamic Leveling Math:** * Calculates user title based on raw XP (Novice: 0-500, Apprentice: 500-2000, Advanced: 2000-5000, Master: 5000+).
  * Calculates the exact percentage required for the progress bar to reach the next tier.
* **Featured Pod Algorithm:** * Sorts the user's `pods` array.
  * Prioritizes highest growth stage (Harvest > Active > Seedling > Planted).
  * Tie-breaker: Highest health percentage.
* **Pod Health Overview:** Streams live environmental data directly from `users/{UID}/sensors`.

## 3. My Pods Screen (Nursery Management)
* **Real-time Rendering:** Maps the dynamic `pods` array into individual plant cards.
* **Time-Based Stage Calculation:** * Calculates exact age using `Date.now() - plantedAt`.
  * `< 7 days` = Planted
  * `7-14 days` = Seedling
  * `14-30 days` = Active
  * `30+ days` = Harvest
* **Lifecycle Management:** Includes an iOS Action Sheet (ellipsis menu) to handle plant removal.
* **Gamification:** Harvesting a plant grants the user `+500 XP` before securely deleting the pod from Firebase.

## 4. Add Pod Screen (Creation)
* **Image Selector:** A horizontal scroll view allowing users to select high-quality, pre-defined Unsplash images for their crop type. Auto-fills plant names based on selection.
* **Unique ID Generation:** Uses Firebase `push()` to generate highly secure, collision-proof IDs for new plants.
* **Data Initialization:** Sets default `healthPercentage` to 100 and captures the exact millisecond `plantedAt` timestamp for future math.

## 5. Analytics Screen (Hardware sync & AI Groundwork)
* **Two-Way Control Sync:** * Listens to `users/{UID}/controls`.
  * Toggling switches triggers Firebase `update()`.
  * Automatically reacts if hardware changes the database state.
* **AI Time-Series Logging:** * Intercepts live sensor updates.
  * Injects a permanent record into `users/{UID}/history/{Timestamp}` to build datasets required for future machine learning predictive models.