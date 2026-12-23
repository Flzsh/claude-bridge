// Bridge's small watcher for Windows, built on this computer by Windows' own C# compiler.
// It says two things, one line each time they change, and keeps nothing:
//   F <1|0> <left> <top> <right> <bottom>   an app fills a whole screen (that screen, in real pixels)
//   K <key> <1|0>                           a key or mouse button went down or up
// Keys are only looked at after "keys 1" is written to its input (the keyboard mode, off at first),
// only as the places of the keys on the board, and only passed on to Bridge as they happen.
// It ends when Bridge does (its input closes).
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Watch {
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct Info { public int Size; public Rect Monitor; public Rect Work; public uint Flags; }
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect rect);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int size);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window, uint flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref Info info);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);

  static volatile bool keys;
  static volatile bool over;

  static string Full() {
    IntPtr window = GetForegroundWindow();
    Rect rect;
    if (window == IntPtr.Zero || !IsWindowVisible(window) || !GetWindowRect(window, out rect)) return "F 0 0 0 0 0";
    var name = new StringBuilder(64);
    GetClassName(window, name, 64);
    string kind = name.ToString();
    // the desktop itself, and Windows' own full-size layers
    if (kind == "Progman" || kind == "WorkerW" || kind == "Shell_TrayWnd" || kind == "XamlExplorerHostIslandWindow" || kind == "Windows.UI.Core.CoreWindow") return "F 0 0 0 0 0";
    var info = new Info();
    info.Size = Marshal.SizeOf(typeof(Info));
    if (!GetMonitorInfo(MonitorFromWindow(window, 2), ref info)) return "F 0 0 0 0 0";
    Rect m = info.Monitor;
    bool full = rect.L <= m.L && rect.T <= m.T && rect.R >= m.R && rect.B >= m.B;
    // a maximised window with borders pokes out a little on every side: that is not full screen
    if (full && rect.L < m.L && rect.T < m.T && rect.B > m.B && info.Work.B == m.B) full = false;
    return full ? "F 1 " + m.L + " " + m.T + " " + m.R + " " + m.B : "F 0 0 0 0 0";
  }

  static void Main() {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
    var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
    output.AutoFlush = true;
    var reader = new Thread(() => {
      var input = new StreamReader(Console.OpenStandardInput());
      string line;
      while ((line = input.ReadLine()) != null) {
        if (line == "keys 1") keys = true;
        if (line == "keys 0") keys = false;
      }
      over = true;
    });
    reader.IsBackground = true;
    reader.Start();
    var down = new bool[256];
    string last = "";
    int turn = 0;
    bool was = false;
    while (!over) {
      try {
        if (keys) {
          for (int key = 1; key < 255; key++) {
            // the plain Shift, Ctrl and Alt repeat what their left and right ones say
            if (key == 16 || key == 17 || key == 18) continue;
            int state = GetAsyncKeyState(key);
            bool now = (state & 0x8000) != 0;
            if (!was) { down[key] = now; continue; }
            if (now != down[key]) { down[key] = now; output.WriteLine("K " + key + (now ? " 1" : " 0")); }
            // pressed and let go between two looks
            else if (!now && (state & 1) != 0) { output.WriteLine("K " + key + " 1"); output.WriteLine("K " + key + " 0"); }
          }
          was = true;
        } else was = false;
        if (turn % (keys ? 40 : 1) == 0) {
          string full = Full();
          if (full != last) { last = full; output.WriteLine(full); }
        }
      } catch (IOException) { return; }
      turn++;
      Thread.Sleep(keys ? 15 : 600);
    }
  }
}
