; The updater invokes NSIS with /UPDATE, even for the first installation
; from a portable ZIP. Do not overwrite a portable copy in the default folder.
!macro NSIS_HOOK_PREINSTALL
  ${If} $UpdateMode = 1
    ReadRegStr $R0 SHCTX "${UNINSTKEY}" "MainBinaryName"
    ${If} $R0 == ""
    ${AndIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${PRODUCTNAME}"
      StrCpy $R1 1
      ${DoWhile} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
        IntOp $R1 $R1 + 1
        StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${PRODUCTNAME}-$R1"
      ${Loop}
      SetOutPath "$INSTDIR"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Keep the login preference across updates. Only remove the entry
  ; owned by this install, never one selected in a different folder.
  ${If} $UpdateMode <> 1
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "InkPaw"
    ${If} $R0 == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "InkPaw"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $UpdateMode = 1
  ${AndIf} $OldMainBinaryName == ""
    ; The standard template skips new Start menu shortcuts in update mode.
    ${If} $NoShortcutMode != 1
    ${AndIfNot} ${FileExists} "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      CreateShortCut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
      !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}
    ; Move only the existing, quoted run entry written by our tray switch.
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "InkPaw"
    StrCpy $R1 $R0 12 -12
    ${If} $R1 == "\InkPaw.exe$\""
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "InkPaw" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
    ${EndIf}
  ${EndIf}
!macroend
