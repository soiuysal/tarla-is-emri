# Driver settings (approved by Iso, 2026-12-09)

## Why
A driver should manage their own details inside the app, and switching driver should be an obvious action (the old "Ben X değilim" link was not).

## What
- Header, top right: a round photo/initial button opening a two-item menu: "Ayarlar", "Kullanıcı değiştir". Drivers only.
- "Ayarlar" is a full-screen section, reachable only after login:
  - Photo: pick from the phone, remove. Warns that it is visible on the "Kimsin?" screen to anyone with the link.
  - Phone: see and change **own** number.
  - Code: current code, new code twice. A wrong current code counts towards the same limits as login.
- Name is not editable (login and job records use it). Saving needs internet.

## Approaches
- Photo in a `foto` cell of `Soforler` as a small JPEG data URL (chosen: no new service or permission, never reaches the public repo).
- Photo in Drive (rejected: new OAuth scope and a re-authorisation by Iso).

## Rule change (approved)
Hard rule 4 gets one exception: a driver sees their own phone number. Nobody sees another driver's.

## Manager drivers screen (approved by Iso, 2026-12-09)
Top-right "Soforler" button on the manager screen: active drivers with photo and phone, and "Kodu yenile" (confirm, new code shown once). Existing codes are never listed.
