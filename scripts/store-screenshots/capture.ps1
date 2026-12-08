# Captures Magnolia's main window to a PNG, ready for the Store.
#
#   powershell -File capture.ps1 -Out shot.png
#
# The app's own automation_capture is macOS-only (src-tauri/src/automation.rs),
# so the Windows screenshots are taken from here instead. PrintWindow with
# PW_RENDERFULLCONTENT first, which works even when the window is partly
# covered; if that comes back blank (WebView2 composites on the GPU and
# sometimes refuses it) the window is raised and read off the screen.
#
# The window is frameless and casts a shadow, which PrintWindow returns as
# a black border, so the border is measured and cropped off: what lands on
# disk is the app and nothing else.
param(
  [Parameter(Mandatory = $true)][string]$Out
)
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;

public struct RECT { public int Left, Top, Right, Bottom; }

public static class Shot {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);

  /** Visible "Tauri Window"s of the named process, largest first. */
  public static List<IntPtr> Windows(string processName) {
    var pids = new HashSet<uint>();
    foreach (var p in System.Diagnostics.Process.GetProcessesByName(processName)) pids.Add((uint)p.Id);
    var found = new List<IntPtr>();
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (!pids.Contains(pid) || !IsWindowVisible(h)) return true;
      var c = new StringBuilder(256); GetClassName(h, c, 256);
      if (c.ToString() == "Tauri Window") found.Add(h);
      return true;
    }, IntPtr.Zero);
    found.Sort((a, b) => Area(b).CompareTo(Area(a)));
    return found;
  }

  public static long Area(IntPtr h) {
    RECT r; if (!GetWindowRect(h, out r)) return 0;
    return (long)(r.Right - r.Left) * (r.Bottom - r.Top);
  }

  /** True if every sampled pixel is the same colour: nothing was drawn. */
  public static bool Blank(Bitmap b) {
    var first = b.GetPixel(0, 0);
    int stepX = Math.Max(1, b.Width / 40), stepY = Math.Max(1, b.Height / 40);
    for (int x = 0; x < b.Width; x += stepX)
      for (int y = 0; y < b.Height; y += stepY)
        if (b.GetPixel(x, y) != first) return false;
    return true;
  }

  /** How many pixels of black shadow surround the window. */
  public static int Border(Bitmap b) {
    int mid = b.Height / 2, max = Math.Min(24, b.Width / 4), n = 0;
    while (n < max) {
      var p = b.GetPixel(n, mid);
      if (p.R > 24 || p.G > 24 || p.B > 24) break;
      n++;
    }
    return n;
  }
}
'@ -ReferencedAssemblies System.Drawing, System.Collections

$wins = [Shot]::Windows('magnolia')
if ($wins.Count -eq 0) { Write-Error 'no visible Magnolia window'; exit 1 }
$h = $wins[0]

$r = New-Object RECT
[void][Shot]::GetWindowRect($h, [ref]$r)
$w = $r.Right - $r.Left
$ht = $r.Bottom - $r.Top
if ($w -le 0 -or $ht -le 0) { Write-Error "window has no size ($w x $ht)"; exit 1 }

# 1. PrintWindow, full content.
$bmp = New-Object System.Drawing.Bitmap $w, $ht
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [Shot]::PrintWindow($h, $hdc, 2)
$g.ReleaseHdc($hdc)
$g.Dispose()

$method = 'PrintWindow'
if (-not $ok -or [Shot]::Blank($bmp)) {
  # 2. Raise it and read the screen.
  $bmp.Dispose()
  [void][Shot]::ShowWindow($h, 5)
  [void][Shot]::SetForegroundWindow($h)
  Start-Sleep -Milliseconds 700
  [void][Shot]::GetWindowRect($h, [ref]$r)
  $w = $r.Right - $r.Left
  $ht = $r.Bottom - $r.Top
  $bmp = New-Object System.Drawing.Bitmap $w, $ht
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($r.Left, $r.Top, 0, 0, (New-Object System.Drawing.Size $w, $ht))
  $g.Dispose()
  $method = 'CopyFromScreen'
  if ([Shot]::Blank($bmp)) { Write-Output 'WARNING the capture is blank' }
}

# Crop the shadow the frameless window casts.
$border = [Shot]::Border($bmp)
$final = $bmp
if ($border -gt 0 -and $bmp.Width -gt $border * 2 -and $bmp.Height -gt $border * 2) {
  $rect = New-Object System.Drawing.Rectangle $border, $border, ($bmp.Width - $border * 2), ($bmp.Height - $border * 2)
  $final = $bmp.Clone($rect, $bmp.PixelFormat)
}

$dir = Split-Path $Out -Parent
if ($dir -and -not (Test-Path $dir)) { New-Item $dir -ItemType Directory -Force | Out-Null }
$final.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "$method $($final.Width)x$($final.Height) (shadow $border px) $Out"
if (-not [object]::ReferenceEquals($final, $bmp)) { $final.Dispose() }
$bmp.Dispose()
