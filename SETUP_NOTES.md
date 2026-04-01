# Claude Development Environment Setup

## Session Date: 2026-03-12

### 1. Conda Configuration
**Objective**: Prevent conda base environment from auto-activating on shell startup.

**Action Taken**:
```bash
conda config --set auto_activate_base false
```

**Effect**: The conda base environment will no longer automatically activate when opening a new terminal. This provides a cleaner shell environment by default.

**Location**: Configuration stored in `~/.condarc`

---

### 2. GNOME Dock Launcher for Claude

**Objective**: Create a convenient launcher that disables VPN and launches Claude in the correct directory.

#### Files Created

##### a) Launcher Script
**Path**: `~/.local/bin/claude-launcher.sh`
**Permissions**: Executable (755)

**Functionality**:
- Disables Surfshark VPN for the session duration
- Opens a terminal in `/home/sven/Claude` directory
- Automatically runs the `claude` command

**Contents**:
```bash
#!/bin/bash
# Claude launcher with VPN disabled
surfshark-vpn disconnect
cd /home/sven/Claude
gnome-terminal -- bash -c 'claude; exec bash'
```

##### b) Desktop Application Entry
**Path**: `~/.local/share/applications/claude-no-vpn.desktop`

**Functionality**:
- Creates a GNOME desktop application entry
- Searchable in Activities menu as "Claude (No VPN)"
- Can be pinned to GNOME dock

**Contents**:
```ini
[Desktop Entry]
Type=Application
Name=Claude (No VPN)
Comment=Launch Claude with VPN disabled
Exec=/home/sven/.local/bin/claude-launcher.sh
Icon=utilities-terminal
Terminal=false
Categories=Development;Utility;
```

#### Usage
1. Open Activities menu
2. Search for "Claude (No VPN)"
3. Right-click the result
4. Select "Add to Dock"
5. Click the dock icon to launch Claude with VPN disabled and terminal in correct directory

---

### Key Benefits
- **No Manual VPN Toggling**: VPN is automatically disabled during Claude sessions
- **Correct Working Directory**: Terminal always starts in `/home/sven/Claude`
- **Quick Access**: Dock launcher provides one-click access to the development environment
- **Clean Shell**: Conda base environment no longer interferes with shell startup

### Related Documentation
- Conda configuration: `~/.condarc`
- System binary location: `~/.local/bin/` (should be in PATH)
- Desktop applications: `~/.local/share/applications/`

---

## Future Reference
If you need to:
- **Modify the launcher**: Edit `~/.local/bin/claude-launcher.sh`
- **Change the icon**: Update the `Icon=` line in the `.desktop` file
- **Re-enable conda base**: Run `conda config --set auto_activate_base true`
- **Remove the launcher**: Delete both the `.sh` and `.desktop` files
