using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

internal static class Setup
{
    private const string AppName = "출퇴근 관리";
    private const string LegacyAppName = "호호 출퇴근 관리";
    private const string LauncherName = "HohoAttendance.exe";
    private const string IconName = "Attendance.ico";

    [STAThread]
    private static void Main()
    {
        if (MessageBox.Show(
            "출퇴근 관리 바로가기를 설치하시겠습니까?\nMicrosoft Edge 앱 창에서 서버에 연결합니다.",
            AppName, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;

        try
        {
            if (EdgeLauncher.FindEdge() == null)
                throw new InvalidOperationException("Microsoft Edge를 설치한 후 다시 설치해 주세요.");

            string installDirectory = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                @"Programs\HohoAttendance");
            string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string startMenu = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
            Install(installDirectory, desktop, startMenu);
            MessageBox.Show(
                "설치했습니다. 바탕화면 또는 시작 메뉴에서 출퇴근 관리를 실행하세요.",
                AppName, MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
        catch (Exception error)
        {
            MessageBox.Show("설치하지 못했습니다.\n" + error.Message, AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    internal static void Install(string installDirectory, string desktop, string startMenu)
    {
        string launcher = Path.Combine(installDirectory, LauncherName);
        string icon = Path.Combine(installDirectory, IconName);
        string desktopShortcut = Path.Combine(desktop, AppName + ".lnk");
        string startShortcut = Path.Combine(startMenu, AppName + ".lnk");
        Type shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType == null) throw new InvalidOperationException("Windows 바로가기 기능을 사용할 수 없습니다.");
        object shell = Activator.CreateInstance(shellType);

        EnsureShortcutAvailable(shell, desktopShortcut, launcher);
        EnsureShortcutAvailable(shell, startShortcut, launcher);
        Directory.CreateDirectory(installDirectory);
        ExtractResource(LauncherName, launcher);
        ExtractResource(IconName, icon);
        CreateShortcut(shell, desktopShortcut, launcher, icon, installDirectory);
        CreateShortcut(shell, startShortcut, launcher, icon, installDirectory);
        RemoveLegacyShortcut(shell, Path.Combine(desktop, LegacyAppName + ".lnk"), launcher);
        RemoveLegacyShortcut(shell, Path.Combine(startMenu, LegacyAppName + ".lnk"), launcher);
    }

    private static void ExtractResource(string resourceName, string destinationPath)
    {
        using (Stream source = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
        {
            if (source == null) throw new InvalidOperationException("설치 파일이 없습니다: " + resourceName);
            using (FileStream destination = new FileStream(destinationPath, FileMode.Create, FileAccess.Write))
                source.CopyTo(destination);
        }
    }

    private static object OpenShortcut(object shell, string path)
    {
        return shell.GetType().InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { path });
    }

    private static void EnsureShortcutAvailable(object shell, string path, string launcher)
    {
        if (!File.Exists(path)) return;
        object shortcut = OpenShortcut(shell, path);
        string target = shortcut.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, shortcut, null) as string;
        if (!String.Equals(target, launcher, StringComparison.OrdinalIgnoreCase))
            throw new IOException("다른 바로가기가 이미 존재합니다: " + path);
    }

    private static void RemoveLegacyShortcut(object shell, string path, string launcher)
    {
        if (!File.Exists(path)) return;
        object shortcut = OpenShortcut(shell, path);
        string target = shortcut.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, shortcut, null) as string;
        if (String.Equals(target, launcher, StringComparison.OrdinalIgnoreCase)) File.Delete(path);
    }

    private static void CreateShortcut(object shell, string path, string launcher, string icon, string installDirectory)
    {
        object shortcut = OpenShortcut(shell, path);
        Type type = shortcut.GetType();
        type.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { launcher });
        type.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { installDirectory });
        type.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { AppName });
        type.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { icon + ",0" });
        type.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
    }
}
