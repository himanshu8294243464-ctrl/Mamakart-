# Build and release checklist

## Automated debug build
The GitHub Actions workflow `.github/workflows/ci.yml` runs backend validation and builds `app-debug.apk` on pushes and pull requests to `main`/`master`. Download the APK from the successful workflow's Artifacts section.

## Local Android build
Requirements: JDK 17, Android SDK Platform 35, Android Build Tools, and Gradle 8.9.

```bash
gradle :app:assembleDebug -PMAMAKART_API_BASE_URL=http://10.0.2.2:4000
```

Output: `app/build/outputs/apk/debug/app-debug.apk`.

## Before distributing to testers
- Configure a reachable HTTPS API endpoint through `-PMAMAKART_API_BASE_URL=https://api.example.com`; do not edit or hard-code production URLs in source.
- Confirm backend is deployed with production secrets and real SMS OTP provider.
- Test login, token expiry/logout, seller approval, product moderation, stock updates and order ownership.
- Test on multiple physical Android devices and network conditions.
- Do not put `ADMIN_API_KEY` or other server secrets in the Android app.

## Play Store release
A debug APK is not a Play Store release. Create and protect an upload keystore, configure release signing through CI secrets, disable development cleartext traffic, set production API URLs, complete privacy/data-safety disclosures, and run release tests before producing an AAB.


## Release network policy
- Debug builds permit cleartext HTTP only to support local emulator development.
- Release builds disable cleartext HTTP; use HTTPS only.
- App backup is disabled because local session preferences contain encrypted tokens.
- Run `gradle :app:lintDebug` and `gradle :app:assembleDebug` in CI before distributing a test build.
