; Select the native UI language without showing MUI's separate language dialog.
; Primary LANGIDs deliberately map regional variants to the same translation.
!include LogicLib.nsh

!macro preInit
  System::Call 'kernel32::GetUserDefaultUILanguage() i.r0'
  IntOp $0 $0 & 0x3ff
  ${Switch} $0
    ${Case} 0x19
      StrCpy $LANGUAGE 1049 ; Russian
      ${Break}
    ${Case} 0x04
      StrCpy $LANGUAGE 2052 ; Simplified Chinese
      ${Break}
    ${Case} 0x12
      StrCpy $LANGUAGE 1042 ; Korean
      ${Break}
    ${Default}
      StrCpy $LANGUAGE 1033 ; English
  ${EndSwitch}
!macroend

!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh

  LangString OathSharingTitle 1033 "Help make oath.tools better"
  LangString OathSharingDescription 1033 "Technical information helps us find bugs faster and improve the app."
  LangString OathSharingPolicy 1033 "Privacy Policy"
  LangString OathSharingChoice 1033 "Send data to help improve the app"
  LangString OathSharingAgree 1033 "I agree"

  LangString OathSharingTitle 1049 "Помогите сделать oath.tools лучше"
  LangString OathSharingDescription 1049 "Техническая информация помогает быстрее находить ошибки и улучшать приложение."
  LangString OathSharingPolicy 1049 "Политика конфиденциальности"
  LangString OathSharingChoice 1049 "Отправлять данные, помогающие разработке приложения"
  LangString OathSharingAgree 1049 "Согласен"

  LangString OathSharingTitle 2052 "帮助改进 oath.tools"
  LangString OathSharingDescription 2052 "技术信息有助于我们更快地发现问题并改进应用。"
  LangString OathSharingPolicy 2052 "隐私政策"
  LangString OathSharingChoice 2052 "发送有助于改进应用的数据"
  LangString OathSharingAgree 2052 "我同意"

  LangString OathSharingTitle 1042 "oath.tools 개선에 도움을 주세요"
  LangString OathSharingDescription 1042 "기술 정보는 문제를 더 빨리 찾고 앱을 개선하는 데 도움이 됩니다."
  LangString OathSharingPolicy 1042 "개인정보 처리방침"
  LangString OathSharingChoice 1042 "앱 개선에 도움이 되는 데이터 보내기"
  LangString OathSharingAgree 1042 "동의합니다"

  Var OathSharingCheckbox
  Var OathSharingDecision
  Var OathSharingDraft
  Var OathSharingNext
  Var OathSharingBack
  Var OathSharingBackLeft
  Var OathSharingNextLeft
  Var OathSharingNextWidth
  Var OathSharingFooterTop
  Var OathSharingFooterHeight

  ; Keep the existing current-user installation path. Allow the template's
  ; native machine flow for a previous machine installation or /allusers.
  !macro customInstallMode
    ${If} $hasPerMachineInstallation != "1"
      StrCpy $isForceCurrentInstall "1"
    ${EndIf}
  !macroend

  !macro customWelcomePage
    !insertmacro skipPageIfUpdated
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customPageAfterChangeDir
    PageEx custom
      PageCallbacks OathSharingShow OathSharingLeave
    PageExEnd

    Function OathSharingShow
      ; The assisted install-mode page sets hasPerUserInstallation even on a
      ; clean install. Read the actual saved install location instead.
      ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${If} ${Silent}
      ${OrIf} ${isUpdated}
      ${OrIf} $installMode != "CurrentUser"
      ${OrIf} $0 != ""
      ${OrIf} ${FileExists} "$APPDATA\oath.tools\usage.json"
      ${OrIf} ${FileExists} "$APPDATA\oath-pricecheck\usage.json"
      ${OrIf} ${FileExists} "$LOCALAPPDATA\oath.tools\installer-data-sharing-v1.txt"
        Abort
      ${EndIf}

      !insertmacro MUI_HEADER_TEXT "$(OathSharingTitle)" ""
      nsDialogs::Create 1018
      Pop $0
      ${If} $0 == error
        Abort
      ${EndIf}

      ${NSD_CreateLabel} 8u 10u 278u 30u "$(OathSharingDescription)"
      Pop $0
      ${NSD_CreateLink} 8u 47u 278u 24u "$(OathSharingPolicy)"
      Pop $0
      ${NSD_OnClick} $0 OathSharingOpenPolicy

      ${NSD_CreateCheckbox} 8u 86u 278u 38u "$(OathSharingChoice)"
      Pop $OathSharingCheckbox
      ${If} $OathSharingDraft == "0"
        ${NSD_Uncheck} $OathSharingCheckbox
      ${Else}
        ${NSD_Check} $OathSharingCheckbox
      ${EndIf}
      ${NSD_OnClick} $OathSharingCheckbox OathSharingToggle
      GetFunctionAddress $0 OathSharingGoBack
      nsDialogs::OnBack $0
      Call OathSharingResizeFooter
      Call OathSharingUpdateButton
      nsDialogs::Show
    FunctionEnd

    Function OathSharingOpenPolicy
      Pop $0
      ExecShell "open" "https://github.com/KhassGit/oath.tools#compatibility-and-privacy"
    FunctionEnd

    ; Widen the existing native action button without replacing keyboard,
    ; focus, tab order or accessibility behavior. Move Back to the left.
    Function OathSharingResizeFooter
      GetDlgItem $OathSharingNext $HWNDPARENT 1
      GetDlgItem $OathSharingBack $HWNDPARENT 3
      System::Call '*(&i4 0,&i4 0,&i4 0,&i4 0)p.r0'
      System::Call 'user32::GetWindowRect(p $OathSharingNext,p r0)'
      System::Call 'user32::MapWindowPoints(p 0,p $HWNDPARENT,p r0,i 2)'
      System::Call '*$0(i.r1,i.r2,i.r3,i.r4)'
      StrCpy $OathSharingNextLeft $1
      StrCpy $OathSharingFooterTop $2
      IntOp $OathSharingNextWidth $3 - $1
      System::Call 'user32::GetWindowRect(p $OathSharingBack,p r0)'
      System::Call 'user32::MapWindowPoints(p 0,p $HWNDPARENT,p r0,i 2)'
      System::Call '*$0(i.r1,i,i,i)'
      StrCpy $OathSharingBackLeft $1
      System::Free $0
      IntOp $1 $OathSharingNextWidth * 3
      IntOp $2 $1 - $OathSharingNextWidth
      IntOp $2 $OathSharingNextLeft - $2
      IntOp $3 $OathSharingNextWidth / 5
      IntOp $OathSharingFooterHeight $4 - $OathSharingFooterTop
      System::Call 'user32::SetWindowPos(p $OathSharingBack,p 0,i r3,i $OathSharingFooterTop,i 0,i 0,i 0x15)'
      System::Call 'user32::SetWindowPos(p $OathSharingNext,p 0,i r2,i $OathSharingFooterTop,i r1,i $OathSharingFooterHeight,i 0x14)'
    FunctionEnd

    Function OathSharingRestoreFooter
      System::Call 'user32::SetWindowPos(p $OathSharingBack,p 0,i $OathSharingBackLeft,i $OathSharingFooterTop,i 0,i 0,i 0x15)'
      System::Call 'user32::SetWindowPos(p $OathSharingNext,p 0,i $OathSharingNextLeft,i $OathSharingFooterTop,i $OathSharingNextWidth,i $OathSharingFooterHeight,i 0x14)'
    FunctionEnd

    Function OathSharingToggle
      Pop $0
      Call OathSharingUpdateButton
    FunctionEnd

    Function OathSharingUpdateButton
      ${NSD_GetState} $OathSharingCheckbox $0
      ${If} $0 == ${BST_CHECKED}
        SendMessage $OathSharingNext ${WM_SETTEXT} 0 "STR:$(OathSharingAgree)"
      ${Else}
        SendMessage $OathSharingNext ${WM_SETTEXT} 0 "STR:$(^InstallBtn)"
      ${EndIf}
    FunctionEnd

    Function OathSharingReadDraft
      ${NSD_GetState} $OathSharingCheckbox $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $OathSharingDraft "1"
      ${Else}
        StrCpy $OathSharingDraft "0"
      ${EndIf}
    FunctionEnd

    Function OathSharingGoBack
      Call OathSharingReadDraft
      Call OathSharingRestoreFooter
    FunctionEnd

    Function OathSharingLeave
      Call OathSharingReadDraft
      StrCpy $OathSharingDecision $OathSharingDraft
      Call OathSharingRestoreFooter
    FunctionEnd
  !macroend

  !macro customInstall
    ${IfNot} ${Silent}
    ${AndIfNot} ${isUpdated}
    ${AndIf} $installMode == "CurrentUser"
    ${AndIf} $OathSharingDecision != ""
      ; No I/O occurs while navigating the wizard or cancelling it. This hook
      ; is after successful package extraction, before the Finish page.
      SetShellVarContext current
      StrCpy $R0 "$LOCALAPPDATA\oath.tools"
      StrCpy $R1 "$R0\installer-data-sharing-v1.txt"
      ${IfNot} ${FileExists} "$R1"
        CreateDirectory "$R0"
        ClearErrors
        FileOpen $R2 "$R1.tmp" w
        ${IfNot} ${Errors}
          FileWrite $R2 "$OathSharingDecision"
          FileClose $R2
          ${IfNot} ${Errors}
            Rename "$R1.tmp" "$R1"
          ${EndIf}
          Delete "$R1.tmp"
        ${EndIf}
      ${EndIf}
      ClearErrors
    ${EndIf}
  !macroend
!endif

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
