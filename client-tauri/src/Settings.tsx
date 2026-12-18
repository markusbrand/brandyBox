import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  TextField,
  FormControlLabel,
  Switch,
  FormControl,
  RadioGroup,
  Radio,
  Alert,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  LinearProgress,
  Collapse,
} from "@mui/material";
import ExpandMore from "@mui/icons-material/ExpandMore";
import ExpandLess from "@mui/icons-material/ExpandLess";
import Refresh from "@mui/icons-material/Refresh";
import FolderOpen from "@mui/icons-material/FolderOpen";
import ContentCopy from "@mui/icons-material/ContentCopy";
import { formatUserFacingError } from "./errors";

function formatBytes(n: number): string {
  if (n < 0) return "0 B";
  if (n >= 1024 ** 4) return `${(n / 1024 ** 4).toFixed(1)} TiB`;
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GiB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MiB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${n} B`;
}

interface SettingsProps {
  email: string | null;
  onLogout: () => void;
}

export default function Settings({ email, onLogout }: SettingsProps) {
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [syncFolder, setSyncFolder] = useState("");
  const [autostart, setAutostart] = useState(false);
  const [baseUrlMode, setBaseUrlMode] = useState<"automatic" | "manual">("automatic");
  const [manualBaseUrl, setManualBaseUrl] = useState("");
  const [storage, setStorage] = useState<{
    used_bytes: number;
    limit_bytes: number | null;
    server_disk_used_bytes?: number | null;
    server_disk_total_bytes?: number | null;
    server_disk_path?: string | null;
  } | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [adminOpen, setAdminOpen] = useState(false);
  const [users, setUsers] = useState<Array<{ email: string; first_name?: string; last_name?: string; is_admin?: boolean; storage_limit_bytes?: number | null }>>([]);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [changePwdError, setChangePwdError] = useState("");
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createUserError, setCreateUserError] = useState("");
  const [adminActionError, setAdminActionError] = useState<string | null>(null);
  const [adminActionSuccess, setAdminActionSuccess] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createdUserInfo, setCreatedUserInfo] = useState<{ email: string; temp_password?: string } | null>(null);
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(null);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserFirst, setNewUserFirst] = useState("");
  const [newUserLast, setNewUserLast] = useState("");
  const [syncFolderError, setSyncFolderError] = useState<string | null>(null);
  const [syncProgress, setSyncProgress] = useState<{ phase: string; current: number; total: number } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  const loadSettings = async () => {
    try {
      const [folder, start, mode, manual, url, stor] = await Promise.all([
        invoke<string>("get_sync_folder_path"),
        invoke<boolean>("get_autostart"),
        invoke<string>("get_base_url_mode"),
        invoke<string>("get_manual_base_url"),
        invoke<string>("get_base_url"),
        invoke<{
          used_bytes: number;
          limit_bytes: number | null;
          server_disk_used_bytes?: number | null;
          server_disk_total_bytes?: number | null;
          server_disk_path?: string | null;
        }>("api_get_storage").catch(() => null),
      ]);
      setSyncFolder(folder);
      setAutostart(start);
      setBaseUrlMode(mode as "automatic" | "manual");
      setManualBaseUrl(manual);
      setBaseUrl(url);
      setStorage(stor);
    } catch {
      // ignore
    }
  };

  const loadUsers = async () => {
    try {
      const list = await invoke<typeof users>("api_list_users");
      setUsers(list);
    } catch {
      setUsers([]);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    getVersion().then(setAppVersion).catch(() => setAppVersion(null));
  }, []);

  useEffect(() => {
    if (adminOpen) loadUsers();
  }, [adminOpen]);

  useEffect(() => {
    type SyncStatus = { status: string; message?: string | null };
    let active = true;
    let receivedEvent = false;
    const applyStatus = ({ status, message }: SyncStatus) => {
      setSyncing(status === "syncing");
      setSyncError(status === "error" ? message ?? null : null);
      setSyncWarning(status === "warning" ? message ?? null : null);
      if (status !== "syncing") setSyncProgress(null);
    };
    const unlistenPromise = listen<SyncStatus>("sync-status", ({ payload }) => {
      if (!active) return;
      receivedEvent = true;
      applyStatus(payload);
      if (payload.status === "synced" || payload.status === "warning") void loadSettings();
    });
    void unlistenPromise.catch(() => {}).then(async () => {
      const snapshot = await invoke<SyncStatus>("get_sync_status");
      if (active && !receivedEvent) applyStatus(snapshot);
    }).catch(() => {});
    return () => {
      active = false;
      void unlistenPromise.then((fn) => fn()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!syncing) return;
    const interval = setInterval(async () => {
      try {
        const p = await invoke<{ phase: string; current: number; total: number } | null>("get_sync_progress");
        if (p) setSyncProgress(p);
      } catch {
        // ignore
      }
    }, 500);
    return () => clearInterval(interval);
  }, [syncing]);

  const handleAutostart = async (_: unknown, checked: boolean) => {
    await invoke("set_autostart", { enabled: checked });
    setAutostart(checked);
  };

  const handleBaseUrlMode = async (mode: string) => {
    await invoke("set_base_url_mode", { mode });
    setBaseUrlMode(mode as "automatic" | "manual");
    const url = await invoke<string>("get_base_url");
    setBaseUrl(url);
  };

  const handleManualUrl = async () => {
    await invoke("set_manual_base_url", { url: manualBaseUrl });
    const url = await invoke<string>("get_base_url");
    setBaseUrl(url);
  };

  const handleChangePassword = async () => {
    setChangePwdError("");
    try {
      await invoke("api_change_password", { currentPassword: currentPwd, newPassword: newPwd });
      setChangePwdOpen(false);
      setCurrentPwd("");
      setNewPwd("");
    } catch (e) {
      setChangePwdError(formatUserFacingError(e));
    }
  };

  const handleCreateUser = async () => {
    setCreateUserError("");
    setAdminActionError(null);
    setAdminActionSuccess(null);
    setCreatingUser(true);
    try {
      const res = await invoke<{
        email: string;
        first_name?: string;
        last_name?: string;
        temp_password?: string;
      }>("api_create_user", {
        email: newUserEmail,
        firstName: newUserFirst,
        lastName: newUserLast,
      });
      setCreateUserOpen(false);
      setNewUserEmail("");
      setNewUserFirst("");
      setNewUserLast("");
      loadUsers();
      if (res?.temp_password) {
        setCreatedUserInfo({
          email: res.email,
          temp_password: res.temp_password,
        });
      } else {
        setAdminActionSuccess("User created successfully. Welcome email sent with login credentials.");
      }
    } catch (e) {
      setCreateUserError(formatUserFacingError(e));
      console.error(e);
    } finally {
      setCreatingUser(false);
    }
  };

  const handleDeleteUser = async (userEmail: string) => {
    if (!confirm(`Delete user ${userEmail}?`)) return;
    setAdminActionError(null);
    try {
      await invoke("api_delete_user", { email: userEmail });
      loadUsers();
    } catch (e) {
      setAdminActionError(formatUserFacingError(e));
      console.error(e);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncError(null);
    setSyncWarning(null);
    setSyncProgress({ phase: "Starting…", current: 0, total: 0 });
    try {
      const res = await invoke<{ started?: boolean; message?: string }>("run_sync");
      if (res && res.started === false) {
        setSyncing(false);
        setSyncProgress(null);
        if (res.message) setSyncWarning(res.message);
      }
      // Sync runs in background; sync-status event will set syncing false and update error/warning
    } catch (e) {
      setSyncing(false);
      setSyncProgress(null);
      setSyncError(formatUserFacingError(e));
      console.error(e);
    }
  };

  return (
    <Box sx={{ p: 2, maxWidth: 560, mx: "auto" }}>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
        Settings
      </Typography>

      <Card sx={{ mb: 2 }} variant="outlined">
        <CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            Account
          </Typography>
          <Typography variant="body1">{email ?? "—"}</Typography>
          {storage && (() => {
            const usedPct =
              storage.limit_bytes != null && storage.limit_bytes > 0
                ? (storage.used_bytes / storage.limit_bytes) * 100
                : 0;
            // Ensure arc is visible when any storage is used (real % can be tiny, e.g. 3 GiB of 3.8 TiB ≈ 0.09%)
            const displayPct =
              storage.used_bytes > 0 && usedPct < 2 ? Math.min(100, Math.max(2, usedPct * 10)) : Math.min(100, usedPct);
            return (
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 2, mt: 1 }}>
              <Box
                sx={{
                  position: "relative",
                  flexShrink: 0,
                  width: 64,
                  height: 64,
                }}
              >
                {/* Grey track = 100% (background) */}
                <CircularProgress
                  variant="determinate"
                  value={100}
                  size={64}
                  thickness={4}
                  sx={{
                    color: "action.disabledBackground",
                    position: "absolute",
                    left: 0,
                    top: 0,
                    zIndex: 0,
                  }}
                />
                {/* Blue arc = used percentage (on top); explicit blue so it's visible in bundled app */}
                <CircularProgress
                  variant="determinate"
                  value={displayPct}
                  size={64}
                  thickness={4}
                  color="primary"
                  sx={{
                    color: "#1a73e8",
                    position: "absolute",
                    left: 0,
                    top: 0,
                    zIndex: 1,
                  }}
                />
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  <strong>Your storage (quota)</strong>
                </Typography>
                {storage.limit_bytes != null && storage.limit_bytes > 0 && (
                  <Typography variant="body2" color="text.secondary">
                    {Math.min(100, (storage.used_bytes / storage.limit_bytes) * 100).toFixed(1)}% used
                  </Typography>
                )}
                <Typography variant="body2" color="text.secondary">
                  Your data: {formatBytes(storage.used_bytes)}
                </Typography>
                {storage.limit_bytes != null && (
                  <>
                    <Typography variant="body2" color="text.secondary">
                      Quota max: {formatBytes(storage.limit_bytes)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Quota available: {formatBytes(Math.max(0, storage.limit_bytes - storage.used_bytes))}
                    </Typography>
                  </>
                )}
                {storage.limit_bytes == null && (
                  <Typography variant="body2" color="text.secondary">
                    Available: No maximum
                  </Typography>
                )}
              </Box>
            </Box>
            );
          })()}
          {storage?.server_disk_total_bytes != null &&
            storage.server_disk_total_bytes > 0 &&
            storage.server_disk_used_bytes != null && (
              <Box sx={{ mt: 1.5, pl: 0, p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="subtitle2" color="text.secondary">
                  <strong>Server disk (entire Pi HDD)</strong>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {formatBytes(storage.server_disk_used_bytes)} used of {formatBytes(storage.server_disk_total_bytes)} total
                </Typography>
                {storage.server_disk_path && (
                  <Typography variant="caption" color="text.disabled" sx={{ display: "block" }}>
                    path: {storage.server_disk_path}
                  </Typography>
                )}
              </Box>
            )}
          <Box sx={{ mt: 1 }}>
            <Button size="small" onClick={() => setChangePwdOpen(true)}>
              Change password
            </Button>
            <Button size="small" color="error" onClick={onLogout} sx={{ ml: 1 }}>
              Log out
            </Button>
          </Box>
          {appVersion != null && (
            <Typography variant="caption" color="text.disabled" sx={{ display: "block", mt: 1.5 }}>
              Client version {appVersion}
            </Typography>
          )}
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }} variant="outlined">
        <CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            Sync folder
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <TextField
              size="small"
              fullWidth
              value={syncFolder}
              onChange={(e) => {
                setSyncFolder(e.target.value);
                setSyncFolderError(null);
              }}
              onBlur={async () => {
                setSyncFolderError(null);
                try {
                  await invoke("set_sync_folder_path", { folder: syncFolder });
                } catch (e) {
                  setSyncFolderError(formatUserFacingError(e));
                  console.error(e);
                }
              }}
              placeholder="e.g. ~/brandyBox"
              error={Boolean(syncFolderError)}
              helperText={syncFolderError ?? "Path is saved when you leave this field"}
            />
          </Box>
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }} variant="outlined">
        <CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            Connection
          </Typography>
          <FormControl component="fieldset" sx={{ display: "block", mb: 1 }}>
            <RadioGroup row value={baseUrlMode} onChange={(_, v) => handleBaseUrlMode(v)}>
              <FormControlLabel value="automatic" control={<Radio />} label="Automatic (LAN / Cloudflare)" />
              <FormControlLabel value="manual" control={<Radio />} label="Manual URL" />
            </RadioGroup>
          </FormControl>
          {baseUrlMode === "manual" && (
            <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
              <TextField
                size="small"
                fullWidth
                label="Base URL"
                value={manualBaseUrl}
                onChange={(e) => setManualBaseUrl(e.target.value)}
                onBlur={handleManualUrl}
              />
            </Box>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            Current: {baseUrl}
          </Typography>
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }} variant="outlined">
        <CardContent>
          <FormControlLabel
            control={<Switch checked={autostart} onChange={handleAutostart} />}
            label="Start Brandy Box when I log in"
          />
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }} variant="outlined">
        <CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            Sync
          </Typography>
          <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
            <Button
              variant="contained"
              startIcon={syncing ? <CircularProgress size={18} color="inherit" /> : <Refresh />}
              onClick={handleSyncNow}
              disabled={syncing}
            >
              Sync now
            </Button>
            <Button
              variant="outlined"
              startIcon={<FolderOpen />}
              onClick={() => invoke("open_logs_folder").catch(() => {})}
            >
              Open logs folder
            </Button>
          </Box>
          {syncError && (
            <Alert severity="error" role="alert" onClose={() => setSyncError(null)} sx={{ mt: 1 }}>
              {syncError}
            </Alert>
          )}
          {syncWarning && (
            <Alert severity="warning" role="alert" onClose={() => setSyncWarning(null)} sx={{ mt: 1 }}>
              {syncWarning}
            </Alert>
          )}
          {syncProgress && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="caption">{syncProgress.phase} {syncProgress.total > 0 ? `${syncProgress.current} / ${syncProgress.total}` : ""}</Typography>
              {syncProgress.total > 0 && (
                <LinearProgress variant="determinate" value={(syncProgress.current / syncProgress.total) * 100} sx={{ mt: 0.5 }} />
              )}
            </Box>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
            Same account on multiple devices: if two copies of a file change before sync, the version that uploads last replaces the other (no merge dialog). Server is source of truth after you confirm the sync folder.
          </Typography>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardContent>
          <Button
            fullWidth
            onClick={() => setAdminOpen(!adminOpen)}
            endIcon={adminOpen ? <ExpandLess /> : <ExpandMore />}
            sx={{ justifyContent: "space-between" }}
          >
            Admin – User management
          </Button>
          <Collapse in={adminOpen}>
            <Box sx={{ mt: 1, maxHeight: 360, overflow: "auto" }}>
              {adminActionError && (
                <Alert severity="error" sx={{ mb: 1 }} onClose={() => setAdminActionError(null)}>
                  {adminActionError}
                </Alert>
              )}
              {adminActionSuccess && (
                <Alert severity="success" sx={{ mb: 1 }} onClose={() => setAdminActionSuccess(null)}>
                  {adminActionSuccess}
                </Alert>
              )}
              <Button
                size="small"
                onClick={() => {
                  setCreateUserError("");
                  setAdminActionSuccess(null);
                  setCreateUserOpen(true);
                }}
              >
                Create user
              </Button>
              <List dense>
                {users.map((u) => (
                  <ListItem key={u.email}>
                    <ListItemText primary={u.email} secondary={u.first_name || u.last_name ? `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() : undefined} />
                    <ListItemSecondaryAction>
                      <IconButton aria-label="Delete user" edge="end" size="small" onClick={() => handleDeleteUser(u.email)} color="error">
                        Delete
                      </IconButton>
                    </ListItemSecondaryAction>
                  </ListItem>
                ))}
              </List>
            </Box>
          </Collapse>
        </CardContent>
      </Card>

      <Dialog open={changePwdOpen} onClose={() => setChangePwdOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Change password</DialogTitle>
        <form onSubmit={(e) => { e.preventDefault(); void handleChangePassword(); }}>
          <DialogContent>
            {changePwdError && <Alert severity="error" sx={{ mb: 1 }}>{changePwdError}</Alert>}
            <TextField fullWidth label="Current password" type="password" value={currentPwd} onChange={(e) => setCurrentPwd(e.target.value)} margin="dense" />
            <TextField fullWidth label="New password" type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} margin="dense" />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setChangePwdOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Change</Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={createUserOpen}
        onClose={() => {
          if (!creatingUser) {
            setCreateUserOpen(false);
            setCreateUserError("");
          }
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Create user</DialogTitle>
        <form onSubmit={(e) => { e.preventDefault(); void handleCreateUser(); }}>
          <DialogContent>
            {createUserError && (
              <Alert severity="error" sx={{ mb: 1 }}>
                {createUserError}
              </Alert>
            )}
            <TextField
              fullWidth
              label="Email"
              type="email"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              margin="dense"
              disabled={creatingUser}
              required
            />
            <TextField
              fullWidth
              label="First name"
              value={newUserFirst}
              onChange={(e) => setNewUserFirst(e.target.value)}
              margin="dense"
              disabled={creatingUser}
              required
            />
            <TextField
              fullWidth
              label="Last name"
              value={newUserLast}
              onChange={(e) => setNewUserLast(e.target.value)}
              margin="dense"
              disabled={creatingUser}
              required
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCreateUserOpen(false)} disabled={creatingUser}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={creatingUser || !newUserEmail.trim()}>
              {creatingUser ? <CircularProgress size={24} /> : "Create"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(createdUserInfo)}
        onClose={() => {
          setCreatedUserInfo(null);
          setCopyStatus(null);
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>User created</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            User <strong>{createdUserInfo?.email}</strong> was created successfully.
          </Typography>
          <Alert severity="info" sx={{ mb: 2 }}>
            SMTP is not configured on the server, so no email was sent. Please securely share this temporary password with the user. It will not be shown again.
          </Alert>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <TextField
              fullWidth
              size="small"
              label="Temporary password"
              value={createdUserInfo?.temp_password ?? ""}
              slotProps={{
                input: {
                  readOnly: true,
                },
              }}
            />
            <Button
              variant="outlined"
              size="medium"
              startIcon={<ContentCopy />}
              onClick={async () => {
                if (!createdUserInfo?.temp_password) return;
                try {
                  await navigator.clipboard.writeText(createdUserInfo.temp_password);
                  setCopyStatus("copied");
                } catch {
                  setCopyStatus("failed");
                }
              }}
            >
              {copyStatus === "copied" ? "Copied" : "Copy"}
            </Button>
          </Box>
          {copyStatus === "failed" && <Alert severity="warning">Clipboard unavailable. Select and copy the password manually.</Alert>}
        </DialogContent>
        <DialogActions>
          <Button
            variant="contained"
            onClick={() => {
              setCreatedUserInfo(null);
              setCopyStatus(null);
            }}
          >
            Done
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
