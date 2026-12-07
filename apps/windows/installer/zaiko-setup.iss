; Zaiko Windows Native Rust Desktop Installer (Inno Setup 6 Script)
[Setup]
AppId={{8E9F72B4-4D3A-4C91-9A2E-7C1D4F09B6A1}
AppName=Zaiko
AppVersion=2.0.0
AppPublisher=Zaiko Logistics Technologies
DefaultDirName={autopf}\Zaiko
DefaultGroupName=Zaiko
OutputDir=..\..\..\release\1.0.0\windows
OutputBaseFilename=Zaiko-2.0.0-Windows-Setup
SetupIconFile=..\src-tauri\icons\icon.ico
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Languages]
Name: "turkish"; MessagesFile: "compiler:Languages\Turkish.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\src-tauri\target\x86_64-pc-windows-gnu\release\zaiko-windows.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\src-tauri\icons\icon.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Zaiko"; Filename: "{app}\zaiko-windows.exe"; IconFilename: "{app}\icon.ico"
Name: "{autodesktop}\Zaiko"; Filename: "{app}\zaiko-windows.exe"; IconFilename: "{app}\icon.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\zaiko-windows.exe"; Description: "{cm:LaunchProgram,Zaiko}"; Flags: nowait postinstall skipifsilent
