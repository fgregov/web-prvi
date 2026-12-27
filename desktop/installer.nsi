; Dust & Oath installer. scripts/desktop.mjs passes VERSION, SOURCE, OUTPUT, SIZE_KB, FILES (the generated list of files) and DESKTOP.
; Installs for the current user only: no administrator rights, no services, nothing that starts with Windows.
Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 32
ManifestDPIAware true
!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh
!include WinVer.nsh
!include "${FILES}"

!define APP "Dust and Oath"
!define SHOWN "Dust && Oath"
!define EXE "DustAndOath.exe"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DustAndOath"
!define DATA "$APPDATA\Dust and Oath"
Name "Dust & Oath" "${SHOWN}"
OutFile "${OUTPUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "Software\DustAndOath" "InstallDir"
ShowInstDetails nevershow
ShowUnInstDetails nevershow
BrandingText "Dust && Oath ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Dust & Oath"
VIAddVersionKey "FileDescription" "Dust & Oath Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Dust & Oath"
VIAddVersionKey "LegalCopyright" "Dust & Oath, an original game"

!define MUI_ICON "${DESKTOP}/icon.ico"
!define MUI_UNICON "${DESKTOP}/icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${DESKTOP}/sidebar.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${DESKTOP}/sidebar.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "This installs the game for your Windows account. No administrator rights, internet connection or other programs are needed.$\r$\n$\r$\nIf an earlier version is installed, it is updated and your saved games stay where they are.$\r$\n$\r$\nClose the game before you continue."
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE checkFolder
!insertmacro MUI_PAGE_DIRECTORY
!define MUI_COMPONENTSPAGE_SMALLDESC
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Start Dust && Oath"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!macro waitClosed un
Function ${un}waitClosed
  again:
    IfFileExists "$INSTDIR\${EXE}" 0 done
    ClearErrors
    FileOpen $0 "$INSTDIR\${EXE}" a
    IfErrors 0 free
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Dust & Oath is still running, or this folder cannot be written to.$\r$\n$\r$\nClose the game and try again." /SD IDCANCEL IDRETRY again
    SetErrorLevel 2
    Abort
  free:
    FileClose $0
  done:
FunctionEnd
!macroend
!insertmacro waitClosed ""
!insertmacro waitClosed "un."

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Dust & Oath needs a 64-bit version of Windows." /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "Dust & Oath needs Windows 10 or newer." /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
  SetShellVarContext current
FunctionEnd
; The game gets a folder of its own, so that removing it later can never touch other files
Function checkFolder
  ${If} ${FileExists} "$INSTDIR\*.*"
  ${AndIfNot} ${FileExists} "$INSTDIR\${EXE}"
    FindFirst $0 $1 "$INSTDIR\*.*"
    loop:
      StrCmp $1 "" empty
      StrCmp $1 "." next
      StrCmp $1 ".." next
      FindClose $0
      StrCpy $INSTDIR "$INSTDIR\${APP}"
      MessageBox MB_OKCANCEL|MB_ICONINFORMATION "That folder already holds other files. The game will be installed in:$\r$\n$INSTDIR" /SD IDOK IDOK out
      Abort
    next:
      FindNext $0 $1
      Goto loop
    empty:
      FindClose $0
    out:
  ${EndIf}
FunctionEnd

Section "Dust & Oath (required)" SecGame
  SectionIn RO
  Call waitClosed
  ClearErrors
  SetOverwrite on
  !insertmacro installFiles
  IfErrors 0 +4
    MessageBox MB_OK|MB_ICONSTOP "Some files could not be written. Check the free space and the folder, then run the setup again." /SD IDOK
    SetErrorLevel 2
    Abort
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall Dust and Oath.exe"
  WriteRegStr HKCU "Software\DustAndOath" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Dust & Oath"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Dust & Oath"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall Dust and Oath.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall Dust and Oath.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" ${SIZE_KB}
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
Section "Start Menu shortcut" SecMenu
  CreateShortcut "$SMPROGRAMS\Dust & Oath.lnk" "$INSTDIR\${EXE}"
SectionEnd
Section /o "Desktop shortcut" SecDesk
  CreateShortcut "$DESKTOP\Dust & Oath.lnk" "$INSTDIR\${EXE}"
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecGame} "The complete game with all voices, music and pictures."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMenu} "Puts the game in the Start Menu."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesk} "Puts the game on the desktop."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function un.onInit
  SetShellVarContext current
FunctionEnd
Section "un.Dust & Oath" UnGame
  SectionIn RO
  Call un.waitClosed
  ; Only what the setup put there is removed
  !insertmacro removeFiles
  Delete "$INSTDIR\Uninstall Dust and Oath.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Dust & Oath.lnk"
  Delete "$DESKTOP\Dust & Oath.lnk"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\DustAndOath"
SectionEnd
Section /o "un.Delete my saved games and settings" UnData
  MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Delete all saved games and settings for good?$\r$\n${DATA}" /SD IDNO IDNO keep
  RMDir /r "${DATA}"
  keep:
SectionEnd
!insertmacro MUI_UNFUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${UnGame} "Removes the program and its shortcuts. Saved games are kept unless you choose otherwise below."
  !insertmacro MUI_DESCRIPTION_TEXT ${UnData} "Off by default. Your progress cannot be brought back afterwards."
!insertmacro MUI_UNFUNCTION_DESCRIPTION_END
