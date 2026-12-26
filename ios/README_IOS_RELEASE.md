# RaeFlow Native iOS & iPadOS App (`ios/App`)

This directory contains the native **SwiftUI + AVFoundation + AVAudioEngine + SceneKit** Xcode project for iPhone and iPad.

## Included Native Frameworks & Features
- **SwiftUI UI**: Dark studio theme (`#06070F`), rotating vinyl player, progressive `AsyncImage` artwork, iPad left-side Queue (`horizontalSizeClass == .regular`), iPhone swipe-up Queue sheet, and `@Environment(\.accessibilityReduceMotion)` support.
- **Audio & Background Playback (`AppDelegate.swift` + `NativeAudioController`)**:
  - `AVAudioSession` `.playback` category for background audio and lock-screen playback.
  - `MPNowPlayingInfoCenter` + `MPRemoteCommandCenter` for Lock Screen & Control Center controls.
  - `AVAudioEngine` + `AVAudioUnitEQ` (10-band EQ: 31 Hz – 16 kHz) + `AVAudioEnvironmentNode` + headphone/call interruption & route-change observers.
  - Measured output sample rate and channel count readout from `AVAudioSession`.
- **Live Listening Rooms (`RoomSyncManager` + `StudioStage3DView`)**:
  - Create / Join rooms with 6-character code, guest display name, host play/pause/next timeline sync, and lazy-loaded `SceneKit` 3D studio stage + participant avatars.

## Building & Distributing with Xcode (macOS Required)
1. On a Mac with **Xcode 15+** installed, open:
   ```bash
   open ios/App/App.xcodeproj
   ```
2. Select the **App** target → **Signing & Capabilities** → choose your **Apple Developer Team** and verify **Background Modes → Audio, AirPlay, and Picture in Picture** is enabled.
3. Connect a physical iPhone or iPad and press **Run (⌘R)** to test background playback, Lock Screen controls, EQ, and Live Rooms.
4. To distribute:
   - **TestFlight / App Store**: Choose **Any iOS Device (arm64)** → **Product → Archive** → **Distribute App → App Store Connect**.
   - Once your TestFlight or App Store link is live, paste it into the **Admin Release Dashboard** on the RaeFlow website (`Get Native App → Admin Release Dashboard → Manage iOS Distribution`).

## Apple Distribution Note
Apple does not permit installing an unsigned or standalone `.ipa` file directly from a website on standard iOS devices. Website-based installation must go through Apple-supported channels (**TestFlight**, **App Store**, or an **Apple-eligible alternative marketplace** in supported regions).
