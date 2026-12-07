!include /CHARSET=UTF8 "${__FILEDIR__}/installer-data-sharing.nsh"

!macro customUnInstall
  ; electron-builder calls this before removing $INSTDIR. Its installer
  ; passes --updated to the old uninstaller on in-place upgrades.
  ${ifNot} ${isUpdated}
    ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      Push $0
      ClearErrors
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --remove-own-login-item' $0
      ${if} ${Errors}
        DetailPrint "Could not start oath.tools login item cleanup."
      ${elseIf} $0 != 0
        DetailPrint "Could not clean up this copy's oath.tools login item."
      ${endIf}
      ClearErrors
      Pop $0
    ${endIf}
  ${endIf}
!macroend
