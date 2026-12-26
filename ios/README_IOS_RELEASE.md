# RaeFlow Native iOS & iPadOS App (`ios/App`)

This directory contains the native **SwiftUI + AVFoundation + AVAudioEngine + SceneKit** Xcode project for iPhone and iPad.

## Apple Web Distribution Eligibility (Direct Website Install)
Apple allows direct iPhone installation from a developer's website **only** under Apple's EU Web Distribution addendum. To qualify, **all** of the following are required:
1. **EU Organization Account**: Enrolled in the Apple Developer Program as an **Organization** (not Individual) incorporated or headquartered in the European Union.
2. **Account Standing & Volume**: At least **2 continuous years** in good standing and **more than 1,000,000 first annual iOS installs in the EU** in the prior calendar year.
3. **App Store Connect Registration**: Accept the *Alternative Terms Addendum for Apps in the EU* and register your distribution domain (`raeflow.onrender.com`) in App Store Connect.
4. **Apple Notarization**: Archive `ios/App/App.xcodeproj` in Xcode on macOS, submit for **Notarization**, and host Apple's notarized alternative distribution package + manifest on your registered domain.
5. **User Region & OS**: End users must be physically in the **EU** on **iOS 17.4+**.

If your account does not meet all five criteria above, direct `.ipa` installation from a website will be blocked by iOS. Use **TestFlight** or the **App Store** instead.

## Remaining Release Steps (macOS + Xcode)
1. On a Mac with **Xcode 15+**, open:
   ```bash
   open ios/App/App.xcodeproj
   ```
2. Select the **App** target → **Signing & Capabilities** → choose your **Apple Developer Team** and confirm **Background Modes → Audio, AirPlay, and Picture in Picture** is enabled.
3. Set your **Version** (`CFBundleShortVersionString`, e.g. `1.0.0`) and **Build** number.
4. Run **Product → Archive** → **Distribute App** (`ios/App/ExportOptions.plist` is included for App Store Connect / TestFlight upload; for EU Web Distribution, choose **Custom → Release Testing / Alternative Distribution Notarization**).
5. Paste the resulting **TestFlight**, **App Store**, or **Apple-Notarized Web Distribution** URL into **Get Native App → Admin Release Dashboard → Manage iOS Distribution Availability** on the RaeFlow website.
