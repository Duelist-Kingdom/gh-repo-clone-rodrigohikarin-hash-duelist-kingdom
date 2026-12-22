using System;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Windows.Forms;

namespace AvalonDesktop {
  static class Program {
    [STAThread]
    static void Main(string[] args) {
      Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
      bool test = args.Length > 0 && args[0] == "--self-test";
      string data = test ? Path.Combine(args[1], "native-self-test.sqlite") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AvalonTournamentStoreManager", "avalon.sqlite");
      bool first;
      using (var mutex = new Mutex(true, test ? "AvalonNativeSelfTest" : "AvalonTournamentStoreManagerNative", out first)) {
        if (!first) { MessageBox.Show("O Avalon já está aberto nesta sessão Windows.", "Avalon"); return; }
        try {
          using (var form = new MainForm(data, test)) {
            if (test) {
              Directory.CreateDirectory(args[1]);
              form.StartPosition = FormStartPosition.Manual; form.Location = new Point(-20000, -20000); form.ShowInTaskbar = false;
              form.Shown += async (sender, e) => {
                try {
                  await form.Initialize(); form.PerformLayout();
                  using (var image = new Bitmap(form.Width, form.Height)) { form.DrawToBitmap(image, new Rectangle(0, 0, image.Width, image.Height)); image.Save(Path.Combine(args[1], "avalon-native-window.png")); }
                  await form.CaptureVerification(args[1]);
                  File.WriteAllText(Path.Combine(args[1], "native-self-test.txt"), "PASS: seleção dos oito jogos, imagens, temas claro/escuro, janela Windows Forms e carregamento das telas locais.");
                } catch (Exception error) { File.WriteAllText(Path.Combine(args[1], "native-self-test.txt"), error.ToString()); Environment.ExitCode = 1; }
                finally { form.Close(); }
              };
            }
            Application.Run(form);
          }
        } catch (Exception error) {
          if (test) { File.WriteAllText(Path.Combine(args[1], "native-self-test.txt"), error.ToString()); Environment.ExitCode = 1; }
          else MessageBox.Show("Não foi possível iniciar o Avalon.\n\n" + error.Message, "Avalon", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
      }
    }
  }
}
