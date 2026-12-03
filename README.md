# TabKit for Tabby

**English** | [한국어](README.ko.md)

A **tab management** plugin for the [Tabby](https://tabby.sh) terminal.

- **Tab groups**: group tabs, save them, and reopen them with one click. Each group has a labeled, colored header; groups can be collapsed and expanded, and you can drag the header to move the whole group.
- **Session restore and workspaces**: reopens tab order, names, colors, split layouts, groups and the active tab exactly as they were. You can also reopen an entry from the previous session history, or save the current state under a name as a **workspace**.
- **Automatic group assignment**: new tabs whose host, profile or tab name matches a regular expression are put into the group you choose.
- **Dropped connection indicator**: the group header shows how many connections have dropped (⚠), and you can reconnect or close them per group.
- **Toolbar**: renames the toolbar shown above SSH, Telnet and Serial tabs (e.g. `root@10.0.0.1:22`), copies connection info with a right-click, and shows info queried directly from the server (load, memory, …).
- **Connect on activation**: tabs that need authentication, such as SSH, connect **when you first open them**, so authentication prompts don't get mixed up between tabs.
- **Languages**: follows Tabby's language setting. English (default), 한국어, 日本語, 简体中文, 繁體中文, Deutsch, Français, Español, Русский, Português. Other languages fall back to English.

> Requires Tabby 1.0.234 or later (desktop). Design notes (Korean): [docs/PLAN.md](docs/PLAN.md)
> Up to 0.2.0 this plugin was called **Tab Groups** (`tabby-tab-groups`). When you install TabKit, saved groups, settings, session history and hotkeys are migrated automatically. Please delete the old plugin folder (if both are installed, both plugins run).

## Screenshots

| Expanded and collapsed (G2) groups | Dragging a group header (preview) | Settings → Groups to open on startup |
|---|---|---|
| ![](docs/screenshot-collapsed.png) | ![](docs/screenshot-group-drag.png) | ![](docs/screenshot-startup-groups.png) |

## Installation

**Tabby plugin manager**: search for `tabkit` in Settings → Plugins and install it.

**Manual installation**
1. `npm install --legacy-peer-deps && npm run build`
2. Copy this folder into Tabby's plugin folder as `tabby-tabkit`.
   - Installed: `%APPDATA%\tabby\plugins\node_modules\tabby-tabkit`
   - Portable: `<Tabby folder>\data\plugins\node_modules\tabby-tabkit`
   - Only `package.json` and `dist/` are needed.
3. Restart Tabby.

## Usage

| To | Do this |
|---|---|
| Create a group | Right-click a tab → **TabKit → New group…** |
| Add or remove tabs | Right-click a tab → TabKit → Add to group / Remove this tab from the group, or drag a tab between tabs of the same group to add it and out of the group to remove it |
| Save group state | Right-click a tab → TabKit → Save group state (or save automatically on exit) |
| Collapse / expand a group | **Click the group header** in the tab bar, use the context menu, or a hotkey (only the header stays visible when collapsed) |
| Move a whole group | **Drag the group header**. Other groups step aside as blocks and the drop position is previewed (Esc cancels). Dragging a tab moves only that tab |
| Open a group or previous session | Right-click a tab → TabKit → Open saved group, the TabKit button in the toolbar, the command palette, or hotkey slots 1–9. Opens after the current tab; each group opens only once (if it's already open, TabKit switches to it; previous sessions skip it) |
| Workspaces | TabKit button in the toolbar → **Save current state as workspace…**; open them from the same menu, the command palette, or the "Ask" startup option. Manage them in Settings → General |
| Reconnect dropped connections | Check ⚠N on the group header → right-click a tab → TabKit → **Reconnect N dropped connections** (or close them) |
| Copy connection info | Right-click the toolbar name → **Copy: …** (formats in Settings → Toolbar) |
| Remove a group | Right-click a tab → TabKit → Remove group (keep tabs). To close the tabs too, use "Close all N tabs in the group…" at the bottom (asks first) |
| Manage | Settings → **TabKit** (General / Tab groups / Toolbar) |

### Settings (Settings → TabKit)
**General**
- **On startup**: restore the last session / open selected groups (toggle them on and drag ⠿ to set the order) / ask / do nothing
  - If Tabby's own **Restore terminal tabs on app start** is on, Tabby restores the tabs. TabKit then doesn't use this option (it is shown disabled) and only reassigns groups (name, color, collapsed state) to the restored tabs.
- **Workspaces**: save all open tabs and groups under a name. Unlike the previous session history, workspaces stay until you delete them. Open, overwrite with current state, rename, delete.
  - Opening adds the tabs after the current tab and skips groups that are already open. Workspaces are stored in `config.yaml` like saved groups (without passwords).
- **Previous session history**: keeps up to 5 snapshots of the tabs at exit. Exiting again with the same state doesn't add a new entry; it updates the time and moves it to the top. Settings only remove entries; open them from the toolbar menu or the "Ask" startup option.
- **Import / export**: exchange saved groups as JSON (file or clipboard), and create groups from profile groups.
- Select boxes (on startup, connection mode) explain each option in a tooltip when you hover the box or an option.

**Tab groups**
- Save group state on exit, connect on activation, move groups by their header
- Saved groups: color, name, favorite, duplicate, delete; drag ⠿ to reorder (= hotkey slots)
  - Per tab: name, color, connection mode, order, remove
  - Changing a name or color applies immediately to open groups and tabs.
- **Automatic group assignment**: a newly opened tab that matches a rule is put into the group with that name.
  - Each rule sets what to match (host, user@host, profile name, profile group, tab name), a regular expression (case-insensitive, partial match), and the group name. Only the first matching rule from the top is used.
  - If a group with that name is open, the tab joins it; otherwise TabKit opens the saved group with that name or creates a new one.
  - Tabs restored on startup, tabs opened with a group, and tabs already in a group are left alone. Invalid expressions are shown in red and ignored. Each rule shows how many open tabs match it.

**Toolbar**
- **Rename in place**: right-click the toolbar name → **Rename** turns it into an input. Enter (or clicking elsewhere) applies, Esc cancels, and an empty name returns to the automatic name. **Reset name** also clears it.
  - Each split pane gets its own name. Variables (`{host}`, …) work here too.
  - A name set this way has the highest priority (right-click name > per-profile name > default name).
  - It is kept across restarts when the tab state is saved (last session, saved group, Tabby's built-in tab restore); otherwise it applies to that tab only.
- Rename the toolbar (on/off). When off, every name, including ones set with right-click, goes back to Tabby's original name.
- Default name: Tabby's original name / profile name / tab name / profile name (user@host) / tab name - host / custom
  - Variables: `{name}` profile name, `{title}` tab name, `{group}` group name, `{user}` user, `{host}` host, `{port}` port
- Per-profile names: a different format per profile. Takes priority over the default name.
- TabKit doesn't change Tabby's layout: it hides the original name and shows the new one in its place. Hover the new name to see the original.
- **Right-click → Copy**: the formats the "Copy" item of the toolbar name's context menu puts on the clipboard. Works even when renaming is off.
  - Default formats (`{host}`, `{user}@{host}`, `{host}:{port}`, `{user}@{host}:{port}`, `ssh {user}@{host} -p {port}`, custom) and per-profile formats.
- **Server info** (off by default): runs commands you define on the SSH server and shows the results in small text after the toolbar name.
  - Each item has a name, a command (pipes and quotes as is) and the profiles it applies to (all SSH connections or one profile). "Add examples" inserts load, memory, disk and uptime commands (Linux).
  - Nothing is typed into the terminal. TabKit opens a separate exec channel on the existing SSH connection (the same approach as the server-stats plugin), so nothing appears in the server's shell history or on screen.
  - **Channel pool**: one exec channel per server (user@host:port). Several terminals connected to the same server share the results of that one channel. The channel loops on the server ("run commands → sleep for the refresh interval (15 s by default)") and streams the results, so it doesn't open a new channel every time.
  - Only servers of visible tabs open a channel. A server that is no longer visible closes its channel after 30 s (keeping the last values) and reopens it as soon as you look again. If the terminal that opened the channel disconnects, the channel moves to another terminal on the same server.
  - Each command has a timeout (10 s by default, when the server has `timeout`); failures and timeouts are shown in red.
  - **Connection uptime** (on by default): how long each terminal has been connected. Restarts on reconnect. Shown even with no items.
  - **Disconnect detection**: when the connection drops, "Disconnected · N min ago" is shown in red; when Tabby still shows it as connected but the server doesn't answer, "No response". The last values are dimmed. The tooltip shows when it disconnected and how long it had been connected.
  - The info is always one line: multi-line output is joined with ` · ` and cut at 40 characters. When the toolbar gets narrow, the info shrinks first, then the name; buttons stay. Cut ends are faded; hover to see the full value.
  - Commands run on the server as is, so don't add slow commands or commands that change server state.

### Hotkeys
Search for "TabKit" in Settings → Hotkeys. No keys are assigned by default.
- Open menu
- Save all tabs as a group
- Save current group
- Collapse/expand current group
- Open group 1–9

Hotkey names follow the language Tabby had when it started; restart Tabby after changing the language.

### Authentication
- If the credentials are in Tabby (vault / password storage), TabKit logs in automatically.
- Otherwise Tabby's authentication prompt appears **when the tab is activated**. While it's open, switching tabs is blocked. Clicking outside cancels it and it appears again on the same tab.
- The plugin never stores passwords. `password` and `passphrase` fields are removed from saved data and exported files.

### Import format
```json
{
  "groups": [
    {
      "name": "Production check",
      "tabs": [
        { "profile": "prod-db-01", "title": "DB", "color": "#e5484d" },
        { "profile": "prod-web-01" }
      ]
    }
  ]
}
```

## Not supported
- Restoring the runtime state of remote shells (running programs, environment variables): closing the app drops the connection, so this isn't possible.
- Typing commands automatically after a tab opens: simulating keystrokes has side effects (input before authentication, duplicate runs), so it isn't supported.
- If a split tab contains several panes that need authentication, the prompts appear one after another. Each prompt shows its `user@host`.

## For plugin developers: tab state API
Plugins that keep per-tab state outside Tabby's recovery token can implement `TabStateContributor`, and TabKit saves and restores it along with the tab.
```ts
import { TabStateContributor } from 'tabby-tabkit'

@Injectable()
export class MyContributor extends TabStateContributor {
    id = 'my-plugin'
    async capture (tab) { return { enabled: tab['myState'] } }
    async restore (tab, data) { tab['myState'] = data.enabled }
}
// NgModule providers: { provide: TabStateContributor, useClass: MyContributor, multi: true }
```

## Translations
Strings live in `src/i18n/`: `en.ts` is the base and lists every key; each other file translates them (`{placeholders}` and HTML tags must stay the same). Plural forms use `key|one`, `key|few`, `key|many` (chosen with `Intl.PluralRules`); the plain key is the "other" form. Missing keys show in English. `npm run check:i18n` checks every catalog.

## Development
```bash
npm install --legacy-peer-deps
npm run check        # typecheck + template check + translation check + build
```
- `tools/check/templates.js`: parses component templates ahead of time. Tabby compiles templates at runtime, so a single template error stops Tabby from starting.
- `tools/check/i18n.js`: checks that every catalog in `src/i18n/` has all English keys and the same placeholders and HTML tags.
- `tools/harness/`: regression tests that start a test Tabby on a **separate Windows desktop** (`launch-hidden.ps1`) and drive it only through CDP, without touching your screen, mouse or keyboard. Scenarios are in `scenarios/regression-*.js`; the port is `TABBY_CDP_PORT` (9334 by default).
- `tools/ssh-server/`: a local SSH server (127.0.0.1:2222) that logs connection and authentication attempts. Its host key is generated at startup.
- The test Tabby is a copy of your Tabby run with an empty `data/` folder. Its config must contain `enableAutomaticUpdates: false`; otherwise a pending update installer runs on exit.

## License
MIT
