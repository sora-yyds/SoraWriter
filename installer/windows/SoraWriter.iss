; SoraWriter Windows installer (Inno Setup 6).
;
; Version, source directory and output directory are supplied by
; scripts/build-installer.cjs through ISCC /D so that package.json stays the
; single source of truth for the version number.
;
;   ISCC /DAppVersion=2.0.0 /DSourceDir=<packaged dir> /DOutputDir=<out dir> SoraWriter.iss

#ifndef AppVersion
  #error AppVersion must be provided with ISCC /DAppVersion=<version>
#endif
#ifndef SourceDir
  #error SourceDir must be provided with ISCC /DSourceDir=<packaged directory>
#endif
#ifndef OutputDir
  #error OutputDir must be provided with ISCC /DOutputDir=<installer output directory>
#endif

#define AppName "SoraWriter"
#define AppPublisher "SoraWriter"
#define AppUrl "https://github.com/sora-yyds/SoraWriter"
#define AppExeName "SoraWriter.exe"
#define ProgId "SoraWriter.Markdown"
#define RepositoryRoot "..\.."

[Setup]
; AppId decides the uninstall key name ({#AppId}_is1) and must stay stable
; across versions, otherwise upgrades leave duplicate uninstall entries.
AppId={{C76C709F-5DF2-46AE-9D32-BF05C551A62E}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
VersionInfoVersion={#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppUrl}
AppSupportURL={#AppUrl}/issues
AppUpdatesURL={#AppUrl}/releases
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
UninstallDisplayName={#AppName} {#AppVersion}
UninstallDisplayIcon={app}\{#AppExeName}
; Per-user by default (no UAC prompt); PrivilegesRequiredOverridesAllowed=dialog
; shows the install-scope page and enables the /ALLUSERS and /CURRENTUSER
; command-line switches. UsePreviousPrivileges (on by default) makes upgrades
; reuse the scope chosen on first install instead of asking again.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; The in-app updater launches the installer while SoraWriter may still be
; running, so the wizard has to be able to close it.
CloseApplications=yes
RestartApplications=no
SetupIconFile={#RepositoryRoot}\assets\favicon.ico
LicenseFile={#RepositoryRoot}\LICENSE
OutputDir={#OutputDir}
OutputBaseFilename={#AppName}-{#AppVersion}-Setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes
ShowLanguageDialog=auto

[Languages]
; ChineseSimplified.isl is the official translation but only ships with Inno
; Setup releases newer than the ones installed locally and on the GitHub Windows
; runner, so it is vendored under Languages\ (see that directory's README.md).
Name: "chinesesimplified"; MessagesFile: "Languages\ChineseSimplified.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExeName}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon

[Registry]
; HKA resolves to HKLM for an all-users install and HKCU for a per-user
; install, so both scopes register in the right place and uninsdeletekey cleans
; up exactly what was written.
Root: HKA; Subkey: "Software\Classes\{#ProgId}"; ValueType: string; ValueName: ""; ValueData: "Markdown 文档"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\{#ProgId}\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\{#AppExeName},0"
Root: HKA; Subkey: "Software\Classes\{#ProgId}\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""

; "Open with" entries are additive and never take a default away from another
; program, so they are written unconditionally. The shell only checks that the
; value exists under OpenWithProgids; its type and data are ignored.
Root: HKA; Subkey: "Software\Classes\.md\OpenWithProgids"; ValueType: string; ValueName: "{#ProgId}"; ValueData: ""; Flags: uninsdeletevalue uninsdeletekeyifempty
Root: HKA; Subkey: "Software\Classes\.markdown\OpenWithProgids"; ValueType: string; ValueName: "{#ProgId}"; ValueData: ""; Flags: uninsdeletevalue uninsdeletekeyifempty

; The extension default is only claimed when no other program holds it (ADR-013),
; so installing SoraWriter never silently replaces an existing Markdown editor.
Root: HKA; Subkey: "Software\Classes\.md"; ValueType: string; ValueName: ""; ValueData: "{#ProgId}"; Flags: uninsdeletevalue uninsdeletekeyifempty; Check: ShouldClaimExtension('.md')
Root: HKA; Subkey: "Software\Classes\.markdown"; ValueType: string; ValueName: ""; ValueData: "{#ProgId}"; Flags: uninsdeletevalue uninsdeletekeyifempty; Check: ShouldClaimExtension('.markdown')

; Uninstall intentionally leaves %APPDATA%\SoraWriter alone: recovery
; snapshots, settings and the recent-file list live there and must survive both
; uninstall and reinstall. There is no [UninstallDelete] section for that reason.

[Run]
Filename: "{app}\{#AppExeName}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  SHCNE_ASSOCCHANGED = $08000000;
  SHCNF_IDLIST = $0000;

procedure SetupShChangeNotify(EventId: Integer; Flags: Cardinal; Item1, Item2: Cardinal);
  external 'SHChangeNotify@shell32.dll stdcall setuponly';

procedure UninstallShChangeNotify(EventId: Integer; Flags: Cardinal; Item1, Item2: Cardinal);
  external 'SHChangeNotify@shell32.dll stdcall uninstallonly';

{ True when the extension has no default program yet, or when SoraWriter is
  already the default. HKEY_CLASSES_ROOT is queried instead of HKA because it
  exposes the merged HKCU-over-HKLM view, which is what the shell resolves.
  An explicit user choice lives under Explorer\FileExts\...\UserChoice and is
  never touched by the installer. }
function ShouldClaimExtension(Extension: String): Boolean;
var
  CurrentProgId: String;
begin
  if not RegQueryStringValue(HKEY_CLASSES_ROOT, Extension, '', CurrentProgId) then
  begin
    Result := True;
    exit;
  end;
  Result := (Trim(CurrentProgId) = '') or (CompareText(Trim(CurrentProgId), '{#ProgId}') = 0);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  { Refresh Explorer's association cache so the Markdown icon and double-click
    behaviour apply without signing out. }
  if CurStep = ssPostInstall then
    SetupShChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, 0, 0);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
    UninstallShChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, 0, 0);
end;
