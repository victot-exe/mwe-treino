# 🏋️ MWE-TREINO

<p align="center">
  <strong>🇺🇸 English</strong> &nbsp;|&nbsp; <a href="./README.pt-BR.md">🇧🇷 Português</a>
</p>

Welcome to **MWE-TREINO**, a mobile app built with **Expo** and **React Native** to help you track and manage your gym workouts.

The app is focused on simplicity, offline-first persistence with SQLite, customizable themes, and optional Android integrations.

---

## 📱 About the App

**MWE-TREINO** is a gym companion app designed to help users:

* Create and manage custom workouts and exercise catalogs
* Execute training sessions with rest timers, sets, reps, and load tracking
* Review complete workout history and progression
* Persist all data locally for 100% offline usage
* Optionally sync completed workouts with **Android Health Connect** and back up/restore data via **Google Drive**

---

## 🔗 Optional Integrations (Android)

Available under **Settings → Integrations** (disabled by default; requires a native Android 8.0+ build / APK):

### ❤️ Android Health Connect
* Automatically records completed strength training sessions in Android's Health Connect ecosystem (syncing with **Samsung Health**, **Google Fit**, and other compatible health apps).
* Supports syncing previous local workout history without creating duplicates.

### ☁️ Google Drive Backup & Restore
* Exports and restores a complete snapshot of your exercises, workouts, history, and theme inside a private app-only folder in your Google Drive (`appDataFolder`).
* Supports manual backup/restore and an optional **automatic backup** after completing each workout.

> ⚠️ **Want to use Google Drive Backup?**
> Because the Google Cloud OAuth integration is currently in testing mode, **please contact me** with your Gmail address so I can add your account to the approved test users list!

---

## 🚀 Getting Started

### 1️⃣ Install dependencies

```bash
npm install
```

### 2️⃣ Configure environment variables (optional — required for Google Drive backup)

Copy `.example.env` to `.env` in the project root and set your Google Cloud Web OAuth Client ID:

```bash
cp .example.env .env
```

### 3️⃣ Start the application

```bash
npx expo start
```

After starting the project, you can open the app using:

* 📱 **Expo Go** (quick UI testing — native Health Connect & Google Drive modules require a native build)
* 🤖 **Android Emulator**
* 🍎 **iOS Simulator**
* 🧪 **Development Build / APK** (recommended for full feature support)

---

## 📦 Building the APK via Docker (Local Build)

You can compile an installable Android `.apk` directly on your machine without manually installing the Android SDK or Java, using **Docker**.

### 📋 Prerequisites
* [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose) installed and running.

### ⚙️ How to build

#### Option 1: PowerShell Script (Recommended on Windows)
```powershell
.\build-apk-docker.ps1
```

#### Option 2: Docker Compose
```bash
docker compose up --build
```

#### Option 3: Docker CLI (Manual)
1. Build the builder image:
```bash
docker build -t mwe-android-builder .
```
2. Run the container mounting the project directory:
```bash
# PowerShell (Windows)
docker run --rm -v "${PWD}:/app" mwe-android-builder

# Bash / Linux / macOS
docker run --rm -v "$(pwd):/app" mwe-android-builder
```

> 💡 **Output:** The installable APK will be generated automatically in the project root as `mwe-treino.apk`.

---

## 🛠️ Tech Stack

* **Expo** & **Expo Router**
* **React Native**
* **TypeScript**
* **Redux Toolkit**
* **SQLite (`expo-sqlite`)** — local offline persistence
* **Android Health Connect (`react-native-health-connect`)**
* **Google Sign-In & Drive API v3 (`@react-native-google-signin/google-signin`)**

---

## 📌 Roadmap

* [x] Training session execution flow
* [x] Workout history
* [x] Android Health Connect integration
* [x] Google Drive backup & restore
* [ ] UI/UX improvements
* [ ] Performance and code refactoring

---

## 📄 License

This project is for study and personal use.

Feel free to explore, test, and contribute 🚀
