; Bộ cài "Dựng cột 3D": cài cho riêng người dùng (không cần quyền quản trị), có biểu tượng, mở file .cot, gỡ cài đặt.
;   makensis -DBAN=1.0.0 bo_cai.nsi      (chạy sau electron-builder --win dir; xem npm run dong-goi)
Unicode true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include x64.nsh
!include LogicLib.nsh
!define TEN "Dựng cột 3D"
!define EXE "Dung Cot 3D.exe"
!define GO "Software\Microsoft\Windows\CurrentVersion\Uninstall\DungCot3D"
!define LOP "Software\Classes"

Name "${TEN}"
OutFile "ban_cai\DungCot3D-Cai-${BAN}.exe"
RequestExecutionLevel user
; Thư mục cố định: lúc cập nhật / gỡ sẽ xóa cả thư mục này, nên không cho chọn chỗ khác
InstallDir "$LOCALAPPDATA\Programs\Dung Cot 3D"
ShowInstDetails nevershow
ShowUninstDetails nevershow
BrandingText "${TEN} ${BAN}"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Vietnamese"

VIProductVersion "${BAN}.0"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "ProductName" "${TEN}"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "FileDescription" "Bộ cài ${TEN}"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "FileVersion" "${BAN}"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "LegalCopyright" ""

; Phần mềm đang chạy thì file exe bị khóa: yêu cầu đóng, không tự tắt (có thể đang sửa dở)
!macro CHO_DONG
  ${Do}
    ${IfNot} ${FileExists} "$INSTDIR\${EXE}"
      ${Break}
    ${EndIf}
    ClearErrors
    Delete "$INSTDIR\${EXE}"
    ${IfNot} ${Errors}
      ${Break}
    ${EndIf}
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${TEN} đang mở. Đóng phần mềm rồi bấm Thử lại (Retry)." /SD IDCANCEL IDRETRY +2
    Abort
  ${Loop}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Phần mềm cần Windows 64-bit."
    Abort
  ${EndIf}
FunctionEnd

Section
  !insertmacro CHO_DONG
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "ban_cai\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Go cai dat.exe"
  CreateShortcut "$SMPROGRAMS\${TEN}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${TEN}.lnk" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${LOP}\.cot" "" "DungCot3D.cot"
  WriteRegStr HKCU "${LOP}\DungCot3D.cot" "" "File cột 3D"
  WriteRegStr HKCU "${LOP}\DungCot3D.cot\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${LOP}\DungCot3D.cot\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  WriteRegStr HKCU "${GO}" "DisplayName" "${TEN}"
  WriteRegStr HKCU "${GO}" "DisplayVersion" "${BAN}"
  WriteRegStr HKCU "${GO}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${GO}" "UninstallString" '"$INSTDIR\Go cai dat.exe"'
  WriteRegDWORD HKCU "${GO}" "NoModify" 1
  WriteRegDWORD HKCU "${GO}" "NoRepair" 1
  WriteRegDWORD HKCU "${GO}" "EstimatedSize" 320000
SectionEnd

; Gỡ phần mềm; các file cột trong Documents\Dung cot 3D được giữ nguyên
Section "Uninstall"
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Dung Cot 3D"
  !insertmacro CHO_DONG
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR"
  Delete "$SMPROGRAMS\${TEN}.lnk"
  Delete "$DESKTOP\${TEN}.lnk"
  DeleteRegKey HKCU "${LOP}\DungCot3D.cot"
  ReadRegStr $0 HKCU "${LOP}\.cot" ""
  ${If} $0 == "DungCot3D.cot"
    DeleteRegKey HKCU "${LOP}\.cot"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  DeleteRegKey HKCU "${GO}"
SectionEnd
