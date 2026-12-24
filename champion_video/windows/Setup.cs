// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("Atelier vidéo M1")]
[assembly: AssemblyProduct("Atelier vidéo M1")]
[assembly: AssemblyFileVersion("1.0.0.0")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyCopyright("© 2026 pierremarcgervais-gif • GPL-3.0-only")]

class Setup : Form
{
    const string Product="Atelier vidéo M1";
    const string Runner="Ouvrir Atelier video.cmd";
    const string Version="1.0.0";
    readonly static string Here=AppDomain.CurrentDomain.BaseDirectory;
    readonly static string HomePath=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AtelierVideoM1");
    Label title=new Label(), text=new Label(), status=new Label();
    CheckBox shortcut=new CheckBox();
    Button go=new Button();
    ProgressBar progress=new ProgressBar();
    bool installed=false;
    bool running=false;

    static void PutZip(Stream src,string root)
    {
        using(var zip=new ZipArchive(src,ZipArchiveMode.Read))
        foreach(var entry in zip.Entries)
        {
            if(entry.Name.Length==0)continue;
            var path=Path.GetFullPath(Path.Combine(root,entry.FullName));
            if(!path.StartsWith(Path.GetFullPath(root)+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                throw new IOException("Chemin de fichier invalide.");
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            entry.ExtractToFile(path,true);
        }
    }
    static bool Valid(string file,string sha)
    {
        if(!File.Exists(file))return false;
        using(var algo=SHA256.Create())
        using(var stream=File.OpenRead(file))
            return BitConverter.ToString(algo.ComputeHash(stream)).Replace("-","").ToLowerInvariant()==sha;
    }
    static void Install(string root, Action<int,string> report)
    {
        if(!Environment.Is64BitOperatingSystem)
            throw new PlatformNotSupportedException("Windows 64 bits est requis.");
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        var runtime=Path.Combine(root,".runtime");
        var py=Path.Combine(runtime,"python");
        var dl=Path.Combine(runtime,"downloads");
        Directory.CreateDirectory(dl);
        Directory.CreateDirectory(Path.Combine(root,"videos"));
        report(3,"Préparation des fichiers de l’atelier…");
        // Fetch and check every dependency before replacing any application file.
        string[] manifest;
        using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
        using(var zip=new ZipArchive(input,ZipArchiveMode.Read))
        using(var reader=new StreamReader(zip.GetEntry("packages.tsv").Open(),Encoding.UTF8))
            manifest=reader.ReadToEnd().Split(new[]{'\r','\n'},StringSplitOptions.RemoveEmptyEntries);
        string pythonFile=null, pythonHash=null;
        int count=0;
        using(var web=new WebClient())
        foreach(var row in manifest)
        {
            if(string.IsNullOrWhiteSpace(row))continue;
            var cols=row.Split('\t');
            var address=new Uri(cols[2]);
            if(address.Scheme!="https")throw new IOException("Adresse de téléchargement incorrecte.");
            var file=Path.Combine(dl,Path.GetFileName(address.AbsolutePath));
            if(cols[0]=="pose")file=Path.Combine(runtime,@"video_models\pose_landmarker_full.task");
            if(cols[0]=="vision")file=Path.Combine(dl,"m1-vision.tgz");
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            report(5+count*11,"Composant "+(++count)+" sur 7 · "+cols[0]);
            if(!Valid(file,cols[1]))
            {
                web.DownloadFile(address,file+".part");
                if(!Valid(file+".part",cols[1]))throw new IOException("Empreinte incorrecte pour "+cols[0]+". Réessaie l’installation.");
                File.Copy(file+".part",file,true);
                File.Delete(file+".part");
            }
            if(cols[0]=="python"){pythonFile=file;pythonHash=cols[1];}
        }
        if(pythonFile==null || !Valid(pythonFile,pythonHash))throw new IOException("Composant Python absent ou incomplet.");
        using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))PutZip(input,root);
        using(var stream=File.OpenRead(pythonFile))PutZip(stream,py);
        File.WriteAllText(Path.Combine(py,"python312._pth"),"python312.zip\r\n.\r\n..\\..\r\n",Encoding.ASCII);
        report(84,"Installation et vérification de la lecture vidéo…");
        var opts=new ProcessStartInfo(Path.Combine(py,"python.exe"),"-m champion_video.bootstrap");
        opts.WorkingDirectory=root;
        opts.UseShellExecute=false;
        opts.CreateNoWindow=true;
        opts.RedirectStandardError=true;
        using(var p=Process.Start(opts)){
            var message=p.StandardError.ReadToEnd();
            p.WaitForExit();
            if(p.ExitCode!=0)throw new IOException("Installation à reprendre.\n"+message);
        }
        report(100,"Installation terminée. Tes prochaines séances peuvent être revues hors ligne.");
    }

    Setup()
    {
        bool update=File.Exists(Path.Combine(HomePath,Runner));
        Text=Product+(update ? " · Mise à jour " : " · Installation ")+Version;
        StartPosition=FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.FixedDialog;
        AutoScaleMode=AutoScaleMode.Dpi;
        MaximizeBox=false;
        ClientSize=new Size(580,405);
        Font=new Font("Segoe UI",10);
        BackColor=Color.FromArgb(21,25,29);
        ForeColor=Color.WhiteSmoke;
        title.Font=new Font("Segoe UI",21,FontStyle.Bold);
        title.Text=Product+" · "+Version;
        title.SetBounds(26,20,520,54);
        text.Text="Analyse tes vidéos et suis ta progression sur ce PC.\n\nInstallation personnelle dans "+HomePath+".\nUne connexion est nécessaire pour télécharger environ 150 Mo.";
        text.SetBounds(30,82,515,115);
        status.SetBounds(30,200,520,50);
        if(update){
            text.Text="La première édition de production prend la suite de la V21.\nTa bibliothèque reste sur ce PC, dans le même dossier.\n\n"+HomePath;
            status.Text="Sauvegarde tes fiches dans Validation, garde tes vidéos à part, puis ferme l’atelier et sa fenêtre de commande.";
        }else{
            status.Text="Première édition de production · Français et anglais";
        }
        progress.SetBounds(30,248,520,8);
        shortcut.Text="Créer un raccourci sur le Bureau";
        shortcut.SetBounds(30,278,315,48);
        shortcut.Checked=!update || File.Exists(Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Product+".lnk"));
        go.FlatStyle=FlatStyle.Flat;
        go.FlatAppearance.BorderSize=0;
        go.Text=update ? "Mettre à jour" : "Installer";
        go.Font=new Font("Segoe UI",11,FontStyle.Bold);
        go.SetBounds(394,278,156,48);
        go.BackColor=Color.FromArgb(196,247,101);
        go.ForeColor=Color.FromArgb(14,19,24);
        var license=new LinkLabel();
        license.SetBounds(30,344,520,50);
        license.LinkColor=Color.FromArgb(196,247,101);
        license.ActiveLinkColor=Color.White;
        license.Text="Versions officielles gratuites · GPL-3.0-only · Sans garantie\n© 2026 pierremarcgervais-gif · Lire la licence";
        license.Click+=(s,e)=>ShowLicense();
        Controls.AddRange(new Control[]{title,text,status,progress,shortcut,go,license});
        FormClosing+=(s,e)=>{if(running)e.Cancel=true;};
        go.Click+=async (s,e)=>{
            if(installed){
                Process.Start(new ProcessStartInfo(Path.Combine(HomePath,Runner)){UseShellExecute=true,WorkingDirectory=HomePath});
                Close();return;
            }
            go.Enabled=false;running=true;shortcut.Enabled=false;
            try{
                await Task.Run(()=>Install(HomePath,(n,msg)=>Invoke(new Action(()=>{progress.Value=n;status.Text=msg;}))));
                installed=true;
                go.Text="Ouvrir";
                text.Text="Ton atelier est prêt. Ajoute une vidéo depuis la bibliothèque pour commencer.\n\nPour le rouvrir, utilise le raccourci ou le fichier "+Runner+" dans "+HomePath+".";
                if(update)text.Text="Mise à jour terminée. Dans Menu → À propos, vérifie la version "+Version+". Rouvre ensuite une série de ta bibliothèque.\n\n"+HomePath;
                if(shortcut.Checked){
                    dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                    dynamic link=shell.CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Product+".lnk"));
                    link.TargetPath=Path.Combine(HomePath,Runner);
                    link.WorkingDirectory=HomePath;
                    link.Save();
                }
            }catch(Exception ex){
                MessageBox.Show(this,ex.Message,Product,MessageBoxButtons.OK,MessageBoxIcon.Warning);
                if(!installed){go.Text="Réessayer";shortcut.Enabled=true;}
            }finally{running=false;go.Enabled=true;}
        };
    }

    void ShowLicense()
    {
        using(var popup=new Form())
        using(var content=new TextBox())
        using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
        using(var zip=new ZipArchive(input,ZipArchiveMode.Read))
        using(var license=new StreamReader(zip.GetEntry("LICENSE.txt").Open(),Encoding.UTF8))
        {
            popup.Text="GNU GPL · Version 3";
            popup.StartPosition=FormStartPosition.CenterParent;
            popup.ClientSize=new Size(730,520);
            content.Multiline=true;
            content.ReadOnly=true;
            content.ScrollBars=ScrollBars.Vertical;
            content.Dock=DockStyle.Fill;
            content.Font=new Font("Consolas",10);
            content.MaxLength=0;
            content.Text=license.ReadToEnd().Replace("\r\n","\n").Replace("\n","\r\n");
            content.Select(0,0);
            popup.Controls.Add(content);
            popup.ShowDialog(this);
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        if(args.Length==1 && args[0]=="--test-install"){
            string logfile=Path.Combine(Here,"verification.txt");
            try{
                File.WriteAllText(logfile,"Test "+Version+Environment.NewLine);
                Install(Path.Combine(Here,"Essai local"),(n,msg)=>File.AppendAllText(logfile,msg+Environment.NewLine));
                return 0;
            }catch(Exception ex){File.AppendAllText(logfile,ex.ToString());return 1;}
        }
        Application.EnableVisualStyles();
        Application.Run(new Setup());
        return 0;
    }
}
