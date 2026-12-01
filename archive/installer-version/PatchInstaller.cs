using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MobileMurderMysteryPatch
{
    public sealed class PatchFile
    {
        public string Name { get; set; }
        public string Before { get; set; }
        public string After { get; set; }
    }

    internal static class Installer
    {
        private const string GameTitle = "Mobile Murder Mystery";
        private const string BackupName = ".mmm-zh-cn.backup.zip";
        private const string Manifest = "patch-manifest.json";
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
        private static readonly HashSet<string> GameFolders = new HashSet<string>(
            new[] { "audio", "css", "data", "fonts", "img", "js", "movies" }, StringComparer.Ordinal);

        public static Stream Resource(string name)
        {
            return typeof(Installer).Assembly.GetManifestResourceStream(name);
        }

        private static bool IsGameFolder(string folder)
        {
            string package = Path.Combine(folder, "package.json");
            if (!File.Exists(Path.Combine(folder, "Game.exe")) || !File.Exists(package))
                return false;

            var config = Json.DeserializeObject(File.ReadAllText(package)) as Dictionary<string, object>;
            object window;
            if (config == null || !config.TryGetValue("window", out window))
                return false;
            var settings = window as Dictionary<string, object>;
            object title;
            return settings != null && settings.TryGetValue("title", out title) && GameTitle.Equals(title);
        }

        public static string FindGameFolder()
        {
            string setupFolder = AppDomain.CurrentDomain.BaseDirectory;
            var candidates = new List<string> { setupFolder, Path.GetFullPath(Path.Combine(setupFolder, "..")) };
            try
            {
                string steam = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", null) as string;
                if (!string.IsNullOrWhiteSpace(steam))
                {
                    var libraries = new List<string> { steam };
                    string folders = Path.Combine(steam, "steamapps", "libraryfolders.vdf");
                    if (File.Exists(folders))
                    {
                        foreach (Match match in Regex.Matches(File.ReadAllText(folders), "\"path\"\\s+\"([^\"]+)\""))
                            libraries.Add(match.Groups[1].Value.Replace(@"\\", @"\"));
                    }
                    candidates.AddRange(libraries.Select(library => Path.Combine(library, "steamapps", "common", GameTitle)));
                }
            }
            catch (Exception error)
            {
                if (!IsFileError(error) && !(error is System.Security.SecurityException) && !(error is ArgumentException))
                    throw;
            }

            foreach (string candidate in candidates)
            {
                try
                {
                    if (IsGameFolder(candidate))
                        return Path.GetFullPath(candidate);
                }
                catch (Exception error)
                {
                    if (!IsFileError(error) && !(error is ArgumentException) && !(error is InvalidOperationException))
                        throw;
                }
            }
            return "";
        }

        public static string Apply(string folder, bool install)
        {
            if (string.IsNullOrWhiteSpace(folder))
                throw new IOException("请选择 Steam 中 Mobile Murder Mystery 的游戏目录。");
            folder = Path.GetFullPath(folder).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
            if (!IsGameFolder(folder))
                throw new IOException("请选择含 Game.exe 的 Mobile Murder Mystery 游戏目录。");

            string lockName = "MMM-ZhCN-" + Hash(Encoding.UTF8.GetBytes(folder.ToUpperInvariant()));
            using (var mutex = new Mutex(false, lockName))
            {
                bool acquired;
                try { acquired = mutex.WaitOne(0); }
                catch (AbandonedMutexException) { acquired = true; }
                if (!acquired)
                    throw new IOException("这个游戏目录正在安装或卸载汉化。");

                try
                {
                    foreach (Process process in Process.GetProcessesByName("Game"))
                    {
                        using (process)
                        {
                            string executable;
                            try { executable = process.MainModule.FileName; }
                            catch (Win32Exception) { continue; }
                            catch (InvalidOperationException) { continue; }
                            if (string.Equals(executable, Path.Combine(folder, "Game.exe"), StringComparison.OrdinalIgnoreCase))
                                throw new IOException("请先退出游戏，再继续。");
                        }
                    }
                    return ApplyLocked(folder, install);
                }
                finally
                {
                    mutex.ReleaseMutex();
                }
            }
        }

        private static string ApplyLocked(string folder, bool install)
        {
            string backup = Path.Combine(folder, BackupName);
            RejectLink(backup);
            bool existingBackup = File.Exists(backup);
            if (!install && !existingBackup)
                return "这个目录里没有通过安装器保存的汉化备份。";

            using (var payload = install ? new ZipArchive(Resource("PatchPayload")) : null)
            using (var backupStream = existingBackup ? File.OpenRead(backup) : null)
            using (var saved = existingBackup ? new ZipArchive(backupStream) : null)
            {
                var files = ReadManifest(existingBackup ? saved : payload);
                if (install && existingBackup)
                {
                    var active = ReadManifest(payload).ToDictionary(file => file.Name, StringComparer.Ordinal);
                    if (files.Length != active.Count || files.Any(file =>
                        !active.ContainsKey(file.Name) || active[file.Name].After != file.After))
                        throw new IOException("检测到另一版本的汉化。请先点「卸载汉化」，再安装当前版本。");
                }

                var current = new Dictionary<string, byte[]>();
                var changes = new List<PatchFile>();
                var desired = new Dictionary<string, byte[]>();
                foreach (PatchFile file in files)
                {
                    string target = GamePath(folder, file.Name);
                    byte[] data = ReadFile(target);
                    string hash = Hash(data);
                    // An identical pre-existing font or plugin belongs to the player's installation.
                    if (!existingBackup && file.Before == null && hash == file.After)
                        file.Before = hash;
                    if (hash != file.Before && (!existingBackup || hash != file.After))
                    {
                        string message = existingBackup
                            ? "游戏文件已被更新或修改，和备份记录不符。请保留游戏目录的汉化备份。"
                            : "游戏文件与适用版本不符。请在 Steam 验证游戏文件，并移除冲突的模组文件。";
                        if (!existingBackup && hash == file.After)
                            message = "检测到已手动安装的汉化文件。请先在 Steam 验证游戏文件完整性，再使用安装器。";
                        throw new IOException(message + "\n\n" + file.Name);
                    }

                    byte[] original = existingBackup && file.Before != null ? ReadEntry(saved, file.Name) : null;
                    if (existingBackup && Hash(original) != file.Before)
                        throw new IOException("备份文件校验失败。\n\n" + file.Name);

                    current.Add(file.Name, data);
                    string expected = install ? file.After : file.Before;
                    byte[] replacement = install ? ReadEntry(payload, file.Name) : original;
                    if (Hash(replacement) != expected)
                        throw new IOException("压缩包中的补丁或备份校验失败。\n\n" + file.Name);
                    if (hash != expected)
                    {
                        changes.Add(file);
                        desired.Add(file.Name, replacement);
                    }
                }

                if (!existingBackup && changes.Count > 0)
                    SaveBackup(backup, files, current);

                var completed = new List<PatchFile>();
                try
                {
                    foreach (PatchFile file in changes)
                    {
                        string target = GamePath(folder, file.Name);
                        if (Hash(ReadFile(target)) != Hash(current[file.Name]))
                            throw new IOException("操作期间文件发生变化。\n\n" + file.Name);
                        WriteFile(target, desired[file.Name]);
                        completed.Add(file);
                    }
                }
                catch (Exception error)
                {
                    if (!IsFileError(error))
                        throw;
                    try
                    {
                        completed.Reverse();
                        foreach (PatchFile file in completed)
                        {
                            string target = GamePath(folder, file.Name);
                            if (Hash(ReadFile(target)) != Hash(desired[file.Name]))
                                throw new IOException("操作期间文件发生变化。\n\n" + file.Name);
                            WriteFile(target, current[file.Name]);
                        }
                    }
                    catch (Exception rollback)
                    {
                        if (!IsFileError(rollback))
                            throw;
                        throw new IOException("文件还原中断，备份仍保存在游戏目录。请关闭占用文件的程序后重试。\n\n" + rollback.Message, error);
                    }
                    throw new IOException("操作中断，已还原本次更改。\n\n" + error.Message, error);
                }
            }

            if (!install)
                File.Delete(backup);

            return install ? "汉化已安装。启动游戏后可在「文本语言」中选择「简体中文」。"
                           : "汉化已卸载，安装前的文件已恢复。";
        }

        private static bool IsFileError(Exception error)
        {
            return error is IOException || error is UnauthorizedAccessException;
        }

        private static PatchFile[] ReadManifest(ZipArchive archive)
        {
            var files = Json.Deserialize<PatchFile[]>(Encoding.UTF8.GetString(ReadEntry(archive, Manifest)));
            if (files == null || files.Length == 0)
                throw new IOException("压缩包的文件清单为空。");
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (PatchFile file in files)
            {
                if (file == null || string.IsNullOrEmpty(file.Name))
                    throw new IOException("压缩包的文件清单缺少路径。");
                string[] parts = file.Name.Split('/');
                if (parts.Length < 2 || !GameFolders.Contains(parts[0]) || !seen.Add(file.Name) ||
                    parts.Any(part => part.Length == 0 || part.EndsWith(".") || part.EndsWith(" ") ||
                        part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) ||
                    !IsHash(file.After) || (file.Before != null && !IsHash(file.Before)))
                    throw new IOException("压缩包的文件清单不完整或含无效路径。\n\n" + file.Name);
            }
            return files;
        }

        private static bool IsHash(string value)
        {
            return value != null && Regex.IsMatch(value, @"\A[0-9a-f]{64}\z");
        }

        private static string GamePath(string folder, string name)
        {
            foreach (string part in name.Split('/'))
            {
                folder = Path.Combine(folder, part);
                RejectLink(folder);
            }
            return folder;
        }

        private static void RejectLink(string path)
        {
            try
            {
                if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                    throw new IOException("请移除补丁路径上的文件链接或目录链接。\n\n" + path);
            }
            catch (FileNotFoundException) { }
            catch (DirectoryNotFoundException) { }
        }

        private static string Hash(byte[] bytes)
        {
            if (bytes == null)
                return null;
            using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
        }

        private static byte[] ReadFile(string path)
        {
            try { return File.ReadAllBytes(path); }
            catch (FileNotFoundException) { return null; }
            catch (DirectoryNotFoundException) { return null; }
        }

        private static byte[] ReadEntry(ZipArchive archive, string name)
        {
            ZipArchiveEntry entry = archive.GetEntry(name);
            if (entry == null)
                throw new IOException("压缩包缺少文件。\n\n" + name);
            using (Stream input = entry.Open())
            using (var output = new MemoryStream())
            {
                input.CopyTo(output);
                return output.ToArray();
            }
        }

        private static void SaveBackup(string path, PatchFile[] files, Dictionary<string, byte[]> contents)
        {
            string temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                using (var output = new FileStream(temporary, FileMode.CreateNew))
                {
                    using (var archive = new ZipArchive(output, ZipArchiveMode.Create, true))
                    {
                        WriteEntry(archive, Manifest, Encoding.UTF8.GetBytes(Json.Serialize(files)));
                        foreach (PatchFile file in files)
                        {
                            if (contents[file.Name] != null)
                                WriteEntry(archive, file.Name, contents[file.Name]);
                        }
                    }
                    output.Flush(true);
                }
                File.Move(temporary, path);
            }
            finally
            {
                File.Delete(temporary);
            }
        }

        private static void WriteEntry(ZipArchive archive, string name, byte[] data)
        {
            using (Stream output = archive.CreateEntry(name).Open())
                output.Write(data, 0, data.Length);
        }

        private static void WriteFile(string path, byte[] data)
        {
            if (data == null)
            {
                File.Delete(path);
                return;
            }

            string directory = Path.GetDirectoryName(path);
            Directory.CreateDirectory(directory);
            string temporary = Path.Combine(directory, ".mmm-zh-cn-" + Guid.NewGuid().ToString("N") + ".tmp");
            try
            {
                using (var output = new FileStream(temporary, FileMode.CreateNew))
                {
                    output.Write(data, 0, data.Length);
                    output.Flush(true);
                }
                if (File.Exists(path))
                    File.Replace(temporary, path, null);
                else
                    File.Move(temporary, path);
            }
            finally
            {
                File.Delete(temporary);
            }
        }
    }

    internal sealed class SetupForm : Form
    {
        private readonly TextBox folder = new TextBox { Dock = DockStyle.Fill };
        private readonly Button browse = new Button { Text = "浏览…", AutoSize = true };
        private readonly Button install = new Button { Text = "安装汉化", AutoSize = true };
        private readonly Button uninstall = new Button { Text = "卸载汉化", AutoSize = true };
        private readonly Label status = new Label { AutoSize = true, MaximumSize = new Size(530, 0) };
        private bool busy;

        public SetupForm()
        {
            Text = "Mobile Murder Mystery 简体中文安装器";
            Font = new Font("Microsoft YaHei UI", 10);
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(576, 280);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;

            var layout = new TableLayoutPanel {
                Dock = DockStyle.Fill, Padding = new Padding(18, 0, 18, 12), ColumnCount = 2, RowCount = 5
            };
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
            layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            var heading = new Label {
                Text = "简体中文安装器", AutoSize = true, Dock = DockStyle.Fill,
                Font = new Font(Font.FontFamily, 17, FontStyle.Bold),
                BackColor = Color.FromArgb(34, 44, 60), ForeColor = Color.White,
                Margin = new Padding(0, 12, 0, 16), Padding = new Padding(14, 12, 14, 12)
            };
            layout.Controls.Add(heading, 0, 0);
            layout.SetColumnSpan(heading, 2);

            var label = new Label { Text = "游戏目录（包含 Game.exe）", AutoSize = true };
            layout.Controls.Add(label, 0, 1);
            layout.SetColumnSpan(label, 2);
            layout.Controls.Add(folder, 0, 2);
            layout.Controls.Add(browse, 1, 2);

            var readme = new Button { Text = "查看说明", AutoSize = true };
            var actions = new FlowLayoutPanel {
                Dock = DockStyle.Fill, AutoSize = true, WrapContents = false, Margin = new Padding(0, 10, 0, 8)
            };
            actions.Controls.AddRange(new Control[] { install, uninstall, readme });
            layout.Controls.Add(actions, 0, 3);
            layout.SetColumnSpan(actions, 2);
            layout.Controls.Add(status, 0, 4);
            layout.SetColumnSpan(status, 2);
            Controls.Add(layout);

            folder.Text = Installer.FindGameFolder();
            status.Text = "请先退出游戏。安装器会备份安装前的文件。";
            browse.Click += (sender, args) => ChooseFolder();
            install.Click += async (sender, args) => await Run(true);
            uninstall.Click += async (sender, args) => await Run(false);
            readme.Click += (sender, args) => ShowReadme();
            FormClosing += (sender, args) => args.Cancel = busy;
        }

        private void ChooseFolder()
        {
            using (var dialog = new FolderBrowserDialog {
                Description = "选择 Mobile Murder Mystery 游戏目录", ShowNewFolderButton = false
            })
            {
                if (Directory.Exists(folder.Text))
                    dialog.SelectedPath = folder.Text;
                if (dialog.ShowDialog(this) == DialogResult.OK)
                    folder.Text = dialog.SelectedPath;
            }
        }

        private async Task Run(bool installing)
        {
            string target = folder.Text.Trim().Trim('"');
            busy = true;
            folder.Enabled = browse.Enabled = install.Enabled = uninstall.Enabled = false;
            status.Text = installing ? "正在校验并安装…" : "正在校验备份并还原…";
            try
            {
                status.Text = await Task.Run(() => Installer.Apply(target, installing));
            }
            catch (Exception error)
            {
                status.Text = "操作未完成。";
                MessageBox.Show(this, error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                busy = false;
                folder.Enabled = browse.Enabled = install.Enabled = uninstall.Enabled = true;
            }
        }

        private void ShowReadme()
        {
            using (var reader = new StreamReader(Installer.Resource("PatchReadme")))
            using (var dialog = new Form {
                Text = "补丁说明", ClientSize = new Size(620, 450), StartPosition = FormStartPosition.CenterParent, Font = Font
            })
            {
                string content = Regex.Replace(reader.ReadToEnd(), @"^#{1,6} +", "", RegexOptions.Multiline).Replace("`", "");
                dialog.Controls.Add(new TextBox {
                    Dock = DockStyle.Fill, Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical,
                    Text = content.Replace("\r\n", "\n").Replace("\n", Environment.NewLine)
                });
                dialog.ShowDialog(this);
            }
        }

        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
        }
    }
}
