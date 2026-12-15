# For IT administrators

This page is for IT teams installing Magnolia on computers their organisation manages. It covers the Microsoft Store version, how to install Magnolia silently, how to stop it from updating itself, and what Magnolia connects to over the internet.

Magnolia is free and open-source, and needs no licence key, account or server. Projects are saved as files on the computer, or wherever the user chooses to save them, and are never uploaded anywhere.

## Installing Magnolia

Every version of Magnolia is published on the [GitHub releases page](https://github.com/caledavis/Magnolia/releases). The links below always download the latest version.

| Platform | File | Installs |
| --- | --- | --- |
| Windows | [Microsoft Store](https://apps.microsoft.com/store/detail/9N8JRC790QDX) (Store ID `9N8JRC790QDX`) | For each user who installs it. Signed by Microsoft, and updated by the Store. |
| Windows | [`Magnolia-win-x64.msi`](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-win-x64.msi) | For every user, into `Program Files`. Needs admin rights. |
| Windows | [`Magnolia-win-x64.exe`](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-win-x64.exe) | For one user, into their own account. Needs no admin rights. |
| macOS (Apple Silicon) | [`Magnolia-mac-arm64.dmg`](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-mac-arm64.dmg) | Into `Applications`. |
| macOS (Intel) | [`Magnolia-mac-x64.dmg`](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-mac-x64.dmg) | Into `Applications`. |
| Linux (Debian, Ubuntu) | [`Magnolia-linux-amd64.deb`](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-linux-amd64.deb) | For every user. |
| Linux (Fedora, openSUSE, RHEL) | [`Magnolia-linux-x86_64.rpm`](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-linux-x86_64.rpm) | For every user. |

### Windows

**From the Microsoft Store.** Magnolia is in the Microsoft Store, signed by Microsoft. In Intune, add it as a `Microsoft Store app (new)` by searching for Magnolia, and assign it like any other Store app. It can also be installed from the command line:

```
winget install --id 9N8JRC790QDX --source msstore
```

The Store keeps this version up to date, so Magnolia never checks for updates itself and the `DisableUpdates` setting has no effect on it. Store updates can arrive a few days after a new version is released on GitHub.

**With the MSI.** Use the MSI to deploy Magnolia with Intune, Configuration Manager, Group Policy or any other tool that installs MSI packages.

**To install Magnolia silently, with updates turned off:**

```
msiexec /i Magnolia-win-x64.msi /qn DISABLEUPDATES=1
```

`DISABLEUPDATES=1` turns off Magnolia's updates for every user of the computer (see [Turning off updates](#turning-off-updates)). Leave it out if you would like Magnolia to keep offering updates.

**To upgrade Magnolia** to a newer version, install the newer MSI the same way. It replaces the older version. The update setting stays as it was, so you do not need to give `DISABLEUPDATES=1` again.

**To uninstall Magnolia:**

```
msiexec /x Magnolia-win-x64.msi /qn
```

Uninstalling leaves the update setting in place, so a later reinstall keeps updates turned off.

::: info
Magnolia's Windows installers on GitHub (the MSI and the `.exe`) are not code-signed; only the Microsoft Store version is. If your organisation uses App Control for Business (WDAC) or AppLocker, either deploy the Store version or allow Magnolia by its file hash or path.
:::

::: tip
Magnolia needs Microsoft Edge WebView2, which comes with Windows 10 and 11. If a computer does not have it, the installer downloads it.
:::

### macOS

Magnolia for macOS is signed with a Developer ID and notarised by Apple (Team ID `DTRLLXT8T7`), so it opens without Gatekeeper warnings. Jamf Pro, Intune, Kandji, Munki and similar tools can deploy the `.dmg` as it is. Magnolia needs macOS 13 or later.

### Linux

Install the `.deb` or `.rpm` with your usual package tools, for example `apt install ./Magnolia-linux-amd64.deb`. The AppImage is for individual users, and is not suited to managed computers.

## Turning off updates

Magnolia checks GitHub for a new version shortly after it opens, and offers to install it. (The Microsoft Store version doesn't: the Store updates it.) On a managed computer you will usually want to roll out new versions yourself instead. When updates are turned off, Magnolia:

- never checks for updates, and never contacts GitHub;
- has no `Check for Updates` menu item; and,
- tells the user in `Preferences` → `Updates` that their organisation manages updates, and to ask their IT team if they need a newer version.

Updates are turned off with a setting named `DisableUpdates`, stored where each system keeps its managed settings. Magnolia reads it when it opens, so a change takes effect the next time Magnolia is opened.

### Windows

**With Group Policy or Intune,** use Magnolia's administrative template. Download [`Magnolia-win-policy-templates.zip`](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-win-policy-templates.zip) and copy `magnolia.admx` and the `en-US` folder into `C:\Windows\PolicyDefinitions`, or into your domain's Central Store. The setting is then under `Computer Configuration` → `Administrative Templates` → `Magnolia` → `Turn off Magnolia's updates` (and the same under `User Configuration`, for particular users). In Intune, import the two files under `Devices` → `Configuration` → `Import ADMX`, then create a profile from the `Imported Administrative templates` template.

**Without the template,** set a `DWORD` value named `DisableUpdates` to `1` in:

```
HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Magnolia
```

The MSI's `DISABLEUPDATES=1` sets this for you. You can also set it with Group Policy Preferences, an Intune script or a command:

```
reg add HKLM\SOFTWARE\Policies\Magnolia /v DisableUpdates /t REG_DWORD /d 1 /f
```

The same value under `HKEY_CURRENT_USER\SOFTWARE\Policies\Magnolia` turns updates off for one user only.

**To turn updates back on,** delete the value:

```
reg delete HKLM\SOFTWARE\Policies\Magnolia /v DisableUpdates /f
```

### macOS

Set the Boolean `DisableUpdates` to `true` in the `com.magnolia.app` preference domain. With Jamf Pro, Intune, Kandji or another MDM, add an Application & Custom Settings (Custom Settings) payload to a configuration profile, with the domain `com.magnolia.app` and this property list:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>DisableUpdates</key>
    <true/>
</dict>
</plist>
```

Without an MDM, you can set it for every user of a Mac in Terminal:

```
sudo defaults write /Library/Preferences/com.magnolia.app DisableUpdates -bool true
```

**To turn updates back on,** remove the profile, or run `sudo defaults delete /Library/Preferences/com.magnolia.app DisableUpdates`.

### Linux

Create the file `/etc/magnolia/policy.json` containing:

```json
{ "DisableUpdates": true }
```

**To turn updates back on,** delete the file, or change `true` to `false`.

::: tip
On every system, the environment variable `MAGNOLIA_DISABLE_UPDATES=1` also turns updates off, for example in a launch script or a virtual desktop.
:::

## Network connections

Magnolia works offline. It only connects to the internet for the following:

| Address | What for | When |
| --- | --- | --- |
| `github.com` and `*.githubusercontent.com` | Checking for and downloading updates | Shortly after Magnolia opens, and when the user clicks `Check for Updates`. Never when updates are turned off, or in the Microsoft Store version. |
| `nominatim.openstreetmap.org` | Finding a place's location | When the user searches for a place in [Edit Location](/guide/locations). |
| `tiles.openfreemap.org` and `fonts.openmaptiles.org` | Map images and labels | When the user opens a map: `Edit Location`, or the `Map` view in an analysis tool. |

Searching for a place sends only the text typed into the search box. No project data is sent anywhere.

Magnolia also uses some connections that never leave the computer:

- **Zotero:** importing from Zotero reads Zotero's local API at `localhost:23119`, when the user chooses to import.
- **AI Assistance:** when the user turns on AI Assistance in `Preferences`, Magnolia listens on `127.0.0.1` only, so that AI apps on the same computer can reach it. It is off by default. See [AI Assistance](/guide/aiassistance).
- **Audio and video:** Magnolia plays a project's recordings through a server on `127.0.0.1`, which only Magnolia uses.

## Where Magnolia keeps its settings

Each user's preferences, list of recent projects and log file are kept in:

| Platform | Folder |
| --- | --- |
| Windows | `%APPDATA%\Magnolia`. The Microsoft Store version uses its own copy, under `%LOCALAPPDATA%\Packages\CaleDavis.Magnolia_awbz07sxc3g4p\LocalCache\Roaming\Magnolia`, unless the user already had `%APPDATA%\Magnolia` from another install. |
| macOS | `~/Library/Application Support/Magnolia` |
| Linux | `~/.config/Magnolia` |

Projects themselves are saved wherever the user saves them, as `.qdpx` files in the REFI-QDA standard format.
