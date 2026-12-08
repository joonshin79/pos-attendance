using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class EdgeLauncher
{
    [STAThread]
    private static void Main()
    {
        try
        {
            string edge = FindEdge();
            if (edge == null)
            {
                MessageBox.Show("Microsoft Edge를 설치한 후 다시 실행해 주세요.", "출퇴근 관리", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            Process.Start(new ProcessStartInfo
            {
                FileName = edge,
                Arguments = "--app=" + GetServerUrl(),
                UseShellExecute = true
            });
        }
        catch (Exception error)
        {
            MessageBox.Show("출퇴근 화면을 열지 못했습니다.\n" + error.Message, "출퇴근 관리", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static string GetServerUrl()
    {
        using (Stream source = Assembly.GetExecutingAssembly().GetManifestResourceStream("ServerUrl"))
        {
            if (source == null) throw new InvalidOperationException("서버 주소가 설정되지 않았습니다.");
            using (StreamReader reader = new StreamReader(source))
            {
                Uri url;
                string value = reader.ReadToEnd().Trim();
                if (!Uri.TryCreate(value, UriKind.Absolute, out url) ||
                    (url.Scheme != Uri.UriSchemeHttp && url.Scheme != Uri.UriSchemeHttps) ||
                    !String.IsNullOrEmpty(url.UserInfo) || !String.IsNullOrEmpty(url.Fragment))
                    throw new InvalidOperationException("서버 주소가 올바르지 않습니다.");
                return url.AbsoluteUri;
            }
        }
    }

    internal static string FindEdge()
    {
        const string appPath = @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe";
        foreach (RegistryKey root in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using (RegistryKey key = root.OpenSubKey(appPath))
            {
                string path = key == null ? null : key.GetValue(null) as string;
                if (!String.IsNullOrEmpty(path) && File.Exists(path)) return path;
            }
        }

        foreach (string directory in new[] {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
        })
        {
            string path = Path.Combine(directory, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(path)) return path;
        }
        return null;
    }
}
