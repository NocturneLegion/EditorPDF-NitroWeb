using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

namespace NitroWebLauncher
{
    static class Program
    {
        private const string Url = "http://127.0.0.1:8765";

        private static bool IsServerAlive()
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(Url + "/api/health");
                req.Proxy = null;
                req.Timeout = 800;
                req.Method = "GET";
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    return resp.StatusCode == HttpStatusCode.OK;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void OpenAppWindow()
        {
            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe")
            };

            foreach (string exe in candidates)
            {
                if (File.Exists(exe))
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = exe,
                        Arguments = "--app=" + Url,
                        UseShellExecute = true
                    });
                    return;
                }
            }

            Process.Start(new ProcessStartInfo
            {
                FileName = Url,
                UseShellExecute = true
            });
        }

        [STAThread]
        static void Main()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string serverScript = Path.Combine(baseDir, "server.py");
            if (!File.Exists(serverScript))
            {
                MessageBox.Show("No se encontró server.py en:\n" + baseDir, "NitroWeb PDF Pro", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            if (!IsServerAlive())
            {
                string pythonw = Path.Combine(baseDir, @".venv\Scripts\pythonw.exe");
                string python = Path.Combine(baseDir, @".venv\Scripts\python.exe");
                string exeToUse = File.Exists(pythonw) ? pythonw : (File.Exists(python) ? python : "pythonw");

                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = exeToUse,
                    Arguments = "\"" + serverScript + "\"",
                    WorkingDirectory = baseDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };

                try
                {
                    Process.Start(psi);
                }
                catch (Exception ex)
                {
                    MessageBox.Show("No se pudo iniciar el servidor PDF:\n" + ex.Message, "NitroWeb PDF Pro", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                bool ready = false;
                for (int i = 0; i < 60; i++)
                {
                    if (IsServerAlive())
                    {
                        ready = true;
                        break;
                    }
                    Thread.Sleep(250);
                }

                if (!ready)
                {
                    MessageBox.Show("El servidor tardó demasiado en responder en " + Url, "NitroWeb PDF Pro", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
            }

            OpenAppWindow();
        }
    }
}
