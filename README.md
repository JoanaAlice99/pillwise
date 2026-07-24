# PillWise

**Your meds, on track.**

PillWise is a React Native (Expo) app for tracking medication doses, managing stock levels, and staying on top of your schedule with period-aware dose counting, overdue detection, and data backup.

## Features

- **Period-based dose tracking** — Automatically calculates expected doses within configurable intervals (daily, every N days)
- **Overdue detection** — Highlights missed doses and shows overdue counts
- **Stock management** — Track boxes and extra pills with low-stock thresholds and visual indicators
- **Dose history** — View recent dose logs with undo support
- **PIN lock** — Optional app-level PIN protection with biometric authentication
- **Edit & manage** — Full CRUD for medications; 4-step wizard for adding, single-page form for editing
- **Data backup** — Export/import all medications and dose logs as JSON via the system share sheet
- **Medical report** — Generate a PDF summary of your medications and doses
- **Calendar integration** — Add depletion-date events to your device calendar
- **Theming** — Light/dark mode with system-follow option
- **Custom alerts** — Themed modal alerts throughout the app

## Tech Stack

- **Framework:** React Native via Expo SDK 57
- **Language:** TypeScript
- **Navigation:** React Navigation (native-stack + bottom-tabs)
- **Database:** SQLite via `expo-sqlite`
- **Storage:** AsyncStorage for PIN/keyed settings
- **UI:** Custom components with Ionicons, system fonts
- **Calendar:** `expo-calendar` (calendar event creation)
- **PDF:** `expo-print`
- **Sharing:** `expo-sharing`
- **File System:** `expo-file-system`

## Getting Started

### Prerequisites

- Node.js 18+
- Expo CLI (`npx expo`)
- iOS Simulator or Android emulator, or a physical device with Expo Go

### Install

```sh
npm install
npx expo install expo-print  # required for PDF generation
```

### Run

```sh
npm start
```

Scan the QR code with Expo Go, or press `a` (Android) / `i` (iOS) to launch on a simulator.

## Build

```sh
npm run android    # expo run:android
npm run ios        # expo run:ios
```

## Project Structure

```
pillwise-rn/
├── App.tsx                    # Root navigator, theme & alert providers
├── src/
│   ├── components/            # Reusable UI components
│   │   ├── AlertDialog.tsx
│   │   ├── FilterBar.tsx
│   │   ├── MedicationCard.tsx
│   │   └── StockBar.tsx
│   ├── models/
│   │   └── Medication.tsx     # Medication data model
│   ├── screens/               # App screens
│   │   ├── HomeScreen.tsx
│   │   ├── MedicationDetailScreen.tsx
│   │   ├── AddMedicationScreen.tsx   # 4-step wizard
│   │   ├── EditMedicationScreen.tsx  # Single-page form
│   │   ├── ProfileScreen.tsx
│   │   ├── SettingsScreen.tsx
│   │   └── PinScreen.tsx
│   └── utils/
│       ├── database.tsx       # SQLite CRUD, migrations
│       ├── theme.tsx          # Light/dark theme context
│       ├── pin.tsx            # PIN hashing & storage
│       ├── alertContext.tsx   # Custom alert provider
│       ├── dateFormatter.tsx
│       └── calculations.tsx
├── assets/                    # Icons and images
├── app.json                   # Expo config
└── package.json
```

## Configuration

Calendar integration requires permissions. On iOS, add to `ios/PillWise/Info.plist`:

```xml
<key>NSCalendarsUsageDescription</key>
<string>PillWise needs to add depletion-date events to your calendar.</string>
<key>NSCalendarsFullAccessUsageDescription</key>
<string>PillWise needs to add depletion-date events to your calendar.</string>
```

On Android, permissions are handled automatically via the Expo config plugin.

## License

MIT
