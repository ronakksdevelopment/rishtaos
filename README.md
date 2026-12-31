# RishtaOS 4.0

Private companion app. Data stays on the device.

## Sync chat
Home > **Sync** > **Chat**. Set a nickname, then one phone taps **Create** and the other **Join** (scan the QR or type the 4 digits).

- Works across any networks (Wi-Fi, mobile data, different cities). Both phones need internet and the app open; unsent messages wait and send on reconnect.
- Messages are end-to-end encrypted and relayed through free public MQTT brokers (EMQX, HiveMQ, Mosquitto), three at once for backup. Brokers see only ciphertext, public keys and timing.
- Free brokers have no uptime promise. For your own broker, set `window.RISHTA_BROKERS = ['wss://...']` before `js/relay.js`.
- Scanning the QR is the safest way to pair; with typed digits, check the name before you tap **Accept**.
- **Disconnect** pauses the link. **Unlink** forgets the other phone and deletes the chat.

## Build APK
Needs Node and Android Studio.
```
npm install
npx cap add android
npx cap sync
npx cap open android
```
In Android Studio: Build > Build APK.

`npx cap sync` also runs `scripts/setup-android.js`, which adds the app icon, splash, status-bar icon and alarm permission.

## Check notifications on the phone
1. Install the APK, finish the intro, tap **Allow**.
2. Profile > Test notification > **Send test**.
3. Save a date a few minutes ahead with a reminder, then close the app.

If nothing arrives: phone Settings > Apps > RishtaOS > allow Notifications and turn off battery restriction.

Note: Google Play allows `USE_EXACT_ALARM` only for calendar and reminder apps.
