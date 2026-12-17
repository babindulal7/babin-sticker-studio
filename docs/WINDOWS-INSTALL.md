# Windows installer

## Build

- **From GitHub:** run the _Build Windows App_ workflow from the Actions tab. It builds on `windows-latest` and uploads the installer and `SHA256SUMS.txt`.
- **On a Windows PC:** run `npm ci`, then `npm run desktop:win`. The installer is written to `release/`.
- Target: NSIS installer, 64-bit (x64). The install is per user, so no administrator rights are needed, and the install folder can be changed.

The file name is `Babin Rentals Sticker App-Setup-<version>-x64.exe`.

## Checksum

Compare the installer with the value in `SHA256SUMS.txt` before running it. In PowerShell:

```powershell
Get-FileHash "Babin Rentals Sticker App-Setup-<version>-x64.exe" -Algorithm SHA256
```

## Signing

The installer is not code-signed, so Windows shows a warning the first time it runs. Signing needs a code-signing certificate, and none has been bought. Whether to buy one is an owner decision. This document does not describe how to get past the warning.

## Install and uninstall

- **Install:** run the `.exe` and follow the steps. Desktop and Start menu shortcuts are created.
- **Uninstall:** Settings > Apps > Installed apps > Babin Rentals Sticker App > Uninstall.
- **Saved data is kept on uninstall.** It is in `%APPDATA%\Babin Rentals Sticker App\`: `app-storage.json` (the save file) and `app-storage.bak.json` (the last good copy). Electron names this folder from `productName` in `package.json`, not from the lowercase package `name`, so a build run from a source checkout (`npm run desktop:start`) uses the same folder.

## Save file safety

- Every save writes a temporary file, keeps the previous save file as `app-storage.bak.json`, and then replaces the save file. If a save fails, the old file stays and the app shows a warning.
- If the save file cannot be read, it is renamed to `app-storage.corrupt-<time>.json` and the backup copy is used.

## Test checklist (owner, on a Windows PC)

- [ ] Install on a clean user account. The app opens and the Library shows the sample items.
- [ ] Add an item, close the app and reopen it. The item is still there.
- [ ] Print Now and the Print page open the native print dialog. Test-print one label on A4 or on the roll.
- [ ] Uninstall, then reinstall. The saved data is still there.
- [ ] Open `%APPDATA%\Babin Rentals Sticker App\` (type it into Run). After adding an item it holds `app-storage.json`. If the data is in a folder with another name, note that name in the ST-07 evidence before changing anything.
- [ ] Build Mac App still produces a working app (Mac regression check).
