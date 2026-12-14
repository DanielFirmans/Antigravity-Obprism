#!/usr/bin/env python3
"""
web/patch_main.py - Dynamic patcher for web/main.js.

Locates the Appearance settings block and injects the Desktop Mode toggle
if not already present. Safe, idempotent, and resilient to upstream changes.
"""

import sys
import os
import re

def patch_main(file_path):
    if not os.path.isfile(file_path):
        print(f"[web-patch] file not found: {file_path}", file=sys.stderr)
        return False

    with open(file_path, "r", encoding="utf-8") as f:
        content = f.read()

    # Always ensure Add Project routes to interactive folder picker (handleStartOsFolderPicker)
    # even when cloud is enabled in 2.38.0+.
    folder_pat = re.compile(
        r'(tooltipText:"Create a project on this computer or remotely\.",onClick:)([A-Za-z0-9_$]+)\.handleStartExistingFlow\b'
    )
    content, folder_patched = folder_pat.subn(r'\1\2.handleStartOsFolderPicker', content)
    if folder_patched:
        print(f"[web-patch] Routed Add Project (cloud-enabled) to handleStartOsFolderPicker ({folder_patched}x)")

    # Inject a compact "Files" button (Android SAF ACTION_OPEN_DOCUMENT_TREE) into
    # the built-in interactive folder picker modal (TNc -> JZ -> KNc rightAddon).
    files_btn_patched = False
    if "fastpick-files-button" not in content:
        anchor = 'placeholder:"Type absolute path or navigate folders..."'
        idx = content.find(anchor)
        if idx == -1:
            print("[web-patch] interactive folder picker placeholder not found", file=sys.stderr)
            return False

        win_start = max(0, idx - 1600)
        win_end = min(len(content), idx + 450)
        win_text = content[win_start:win_end]

        react_m = re.search(
            r'([A-Za-z0-9_$]+)\.createElement\([A-Za-z0-9_$]+,\{items:[A-Za-z0-9_$]+,zClassName:"z-\[5100\]"',
            win_text,
        )
        btn_m = re.search(
            r'createElement\(([A-Za-z0-9_$]+),\{size:"md",variant:"secondary",\s*onClick:',
            win_text,
        )
        icon_m = re.search(
            r'createElement\(([A-Za-z0-9_$]+),\{name:[^,}]+,size:18\}',
            win_text,
        )
        ib_pat = re.compile(
            r'(inputBoxProps:\{placeholder:"Type absolute path or navigate folders\.\.\.",.*?'
            r'onEnterWithoutSelection:([A-Za-z0-9_$]+)=>\{\2=\2\.trim\(\)\|\|[A-Za-z0-9_$]+;[A-Za-z0-9_$]+\(\2,([A-Za-z0-9_$]+)\)\})(\})'
        )
        ib_m = ib_pat.search(win_text)

        if not (react_m and btn_m and icon_m and ib_m):
            print(
                f"[web-patch] failed to detect interactive folder picker components: "
                f"react={bool(react_m)}, btn={bool(btn_m)}, icon={bool(icon_m)}, inputBox={bool(ib_m)}",
                file=sys.stderr,
            )
            return False

        fp_react = react_m.group(1)
        fp_btn = btn_m.group(1)
        fp_icon = icon_m.group(1)
        fp_nav = ib_m.group(3)

        right_addon = (
            f',rightAddon:window.dialog&&typeof window.dialog.showOpenDialog==="function"?'
            f'{fp_react}.createElement({fp_btn},{{size:"md",variant:"secondary","data-testid":"fastpick-files-button",'
            f'className:"ml-1 shrink-0 gap-1",title:"Pilih dari Files",'
            f'onClick:()=>{{Promise.resolve(window.dialog.showOpenDialog()).then(J=>{{'
            f'var K=typeof J==="string"?J:Array.isArray(J)?J[0]:J&&Array.isArray(J.filePaths)?J.filePaths[0]:null;'
            f'K&&{fp_nav}(K)}}).catch(()=>{{}})}},type:"button"}},'
            f'{fp_react}.createElement({fp_icon},{{name:"folder_open",size:15}}),"Files"):null'
        )
        new_win = (
            win_text[:ib_m.start()]
            + ib_m.group(1)
            + right_addon
            + ib_m.group(4)
            + win_text[ib_m.end():]
        )
        content = content[:win_start] + new_win + content[win_end:]
        files_btn_patched = True
        print("[web-patch] Injected Files button into built-in interactive folder picker modal")

    # Remove Model Selector upgrade prompt / footer below "View Usage" while keeping "View Usage" intact.
    upgrade_footer_patched = False
    if "model-selector-plan-footer" in content:
        foot_idx = content.find("model-selector-plan-footer")
        f_start = max(0, foot_idx - 900)
        f_end = min(len(content), foot_idx + 650)
        f_win = content[f_start:f_end]

        f_win, n_top_sep = re.subn(
            r'\(([A-Za-z0-9_$]+)\|\|([A-Za-z0-9_$]+)\|\|([A-Za-z0-9_$]+)\|\|([A-Za-z0-9_$]+)\)&&(?=[A-Za-z0-9_$]+\.createElement\([A-Za-z0-9_$]+,\s*null\))',
            r'(\1||\2||\3)&&',
            f_win,
            count=1,
        )
        f_win, n_footer = re.subn(
            r'([A-Za-z0-9_$]+)&&\(([A-Za-z0-9_$]+)\|\|([A-Za-z0-9_$]+)\)&&([A-Za-z0-9_$]+)\.createElement\([A-Za-z0-9_$]+,\s*null\),\s*\1&&\4\.createElement\([A-Za-z0-9_$]+,\s*\{upgrade:\1,surface:"plan_footer",testId:"model-selector-plan-footer"\}\)',
            'null,null',
            f_win,
            count=1,
        )
        f_win, n_sticky = re.subn(
            r'([A-Za-z0-9_$]+)&&(?=[A-Za-z0-9_$]+\.createElement\("div",\{className:"sticky bottom-0 z-10"\}\))',
            '!1&&',
            f_win,
            count=1,
        )
        if n_footer != 1:
            print(
                f"[web-patch] failed to remove model-selector-plan-footer cleanly "
                f"(top_sep={n_top_sep}, footer={n_footer}, sticky={n_sticky})",
                file=sys.stderr,
            )
            return False
        content = content[:f_start] + f_win + content[f_end:]
        upgrade_footer_patched = True
        print("[web-patch] Removed model selector upgrade footer below View Usage")

    if (
        ("Desktop Mode" in content or "ag_desktop_mode" in content)
        and ("Ultra Desktop Mode" in content or "ag_ultra_desktop_mode" in content)
        and ("Ultra Desktop: Fixed Zoom" in content or "ag_ultra_desktop_fixed_zoom" in content)
        and ("Ultra Desktop: Landscape Width" in content or "ag_ultra_desktop_landscape_width" in content)
        and ("Fullscreen Mode" in content or "ag_fullscreen_style" in content)
        and ("Fullscreen: Top Safe Margin" in content or "ag_fullscreen_top_margin_pct" in content)
        and ("Double-Back to Exit" in content or "ag_double_back_exit" in content)
        and ("Lock Horizontal" in content or "ag_lock_horizontal" in content)
        and ("Keep Screen On" in content or "ag_keep_screen_on" in content)
    ):
        if folder_patched or files_btn_patched or upgrade_footer_patched:
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(content)
        print("[web-patch] Appearance toggles already present in main.js")
        return True

    # 1. State hook injection pattern in Appearance component:
    # Matches: var C=g!==3,D=g!==2,E=F=>G=>{F===t&&v(G)}; or 2.33.0: B=b!==3;var E=b!==2;
    hook_pattern = re.compile(r'(var\s+[A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==3,\s*[A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==2,\s*[A-Za-z0-9_$]+=[A-Za-z0-9_$]+=>\s*[A-Za-z0-9_$]+=>\{.*?\};)')
    hook_match = hook_pattern.search(content)
    if not hook_match:
        hook_pattern = re.compile(r'([A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==3;\s*var\s+[A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==2;)')
        hook_match = hook_pattern.search(content)

    # 2. JSX Theme element injection: find Theme element in Appearance
    theme_idx = content.find('{label:"Theme"')
    theme_match = None
    react_id = "A"
    if theme_idx != -1:
        # Search backwards within a reasonable window (e.g. 100 chars) for createElement
        window_start = max(0, theme_idx - 100)
        window_end = min(len(content), theme_idx + 500)
        window_text = content[window_start:window_end]
        theme_pattern = re.compile(
            r'([A-Za-z0-9_$]+)\.createElement\(([A-Za-z0-9_$]+),\{label:"Theme",.*?onSelect:[A-Za-z0-9_$]+\}\)'
        )
        theme_match = theme_pattern.search(window_text)
        if theme_match:
            react_id = theme_match.group(1)

    if not hook_match or not theme_match:
        print(f"[web-patch] patterns not matched: hook={bool(hook_match)}, theme={bool(theme_match)}", file=sys.stderr)
        return False

    orig_hook = hook_match.group(1)
    injected_hook = (
        f"var [isDesktop,setIsDesktop]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.isDesktopMode==='function')return window.Android.isDesktopMode();"
        "var s=localStorage.getItem('ag_desktop_mode');return s===null?!1:s==='true'}catch(_){return !1}});"
        f"var onDesktopToggle=(0,{react_id}.useCallback)(v=>{{"
        "setIsDesktop(v);try{localStorage.setItem('ag_desktop_mode',String(v));"
        "if(window.Android&&typeof window.Android.setDesktopMode==='function')window.Android.setDesktopMode(v)}catch(_){}},[]);"
        f"var [isUltraDesktop,setIsUltraDesktop]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.isUltraDesktopMode==='function')return window.Android.isUltraDesktopMode();"
        "var s=localStorage.getItem('ag_ultra_desktop_mode');return s===null?!1:s==='true'}catch(_){return !1}});"
        f"var onUltraDesktopToggle=(0,{react_id}.useCallback)(v=>{{"
        "setIsUltraDesktop(v);try{localStorage.setItem('ag_ultra_desktop_mode',String(v));"
        "if(window.Android&&typeof window.Android.setUltraDesktopMode==='function')window.Android.setUltraDesktopMode(v)}catch(_){}},[]);"
        f"var [isUltraDesktopFixedZoom,setIsUltraDesktopFixedZoom]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.isUltraDesktopFixedZoom==='function')return window.Android.isUltraDesktopFixedZoom();"
        "var s=localStorage.getItem('ag_ultra_desktop_fixed_zoom');return s===null?!0:s==='true'}catch(_){return !0}});"
        f"var onUltraDesktopFixedZoomToggle=(0,{react_id}.useCallback)(v=>{{"
        "setIsUltraDesktopFixedZoom(v);try{localStorage.setItem('ag_ultra_desktop_fixed_zoom',String(v));"
        "if(window.Android&&typeof window.Android.setUltraDesktopFixedZoom==='function')window.Android.setUltraDesktopFixedZoom(v)}catch(_){}},[]);"
        "var ultraWidthOptions=[1280,1440,1600,1920,2240];"
        "var resolveUltraWidth=v=>v===1280?\"1280px (Compact)\":v===1440?\"1440px (PC)\":v===1600?\"1600px (Wide)\":v===1920?\"1920px (Full HD)\":\"2240px (Ultra Wide)\";"
        f"var [ultraDesktopWidth,setUltraDesktopWidth]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.getUltraDesktopLandscapeWidth==='function')return window.Android.getUltraDesktopLandscapeWidth();"
        "var s=parseInt(localStorage.getItem('ag_ultra_desktop_landscape_width')||'',10);return ultraWidthOptions.indexOf(s)!==-1?s:1600}catch(_){return 1600}});"
        f"var onUltraDesktopWidthChange=(0,{react_id}.useCallback)(v=>{{"
        "var n=ultraWidthOptions.indexOf(v)!==-1?v:1600;setUltraDesktopWidth(n);try{localStorage.setItem('ag_ultra_desktop_landscape_width',String(n));"
        "if(window.Android&&typeof window.Android.setUltraDesktopLandscapeWidth==='function')window.Android.setUltraDesktopLandscapeWidth(n)}catch(_){}},[]);"
        "var fullscreenStyleOptions=[\"full\",\"nav_hidden\",\"off\"];"
        "var resolveFullscreenStyle=v=>v===\"full\"?\"Full Immersive (Game Mode)\":v===\"nav_hidden\"?\"Status Bar Visible (Hide Nav Bar)\":\"Off (Normal Bars)\";"
        f"var [fullscreenStyle,setFullscreenStyle]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.getFullscreenStyle==='function')return window.Android.getFullscreenStyle();"
        "var s=localStorage.getItem('ag_fullscreen_style');return fullscreenStyleOptions.indexOf(s)!==-1?s:'full'}catch(_){return 'full'}});"
        f"var onFullscreenStyleChange=(0,{react_id}.useCallback)(v=>{{"
        "var s=fullscreenStyleOptions.indexOf(v)!==-1?v:'full';setFullscreenStyle(s);try{localStorage.setItem('ag_fullscreen_style',s);"
        "localStorage.setItem('ag_fullscreen_mode',String(s!=='off'));"
        "if(window.Android&&typeof window.Android.setFullscreenStyle==='function')window.Android.setFullscreenStyle(s)}catch(_){}},[]);"
        "var topMarginOptions=[0,35,50,75,100];"
        "var resolveTopMargin=v=>v===0?\"Off (0%)\":v===35?\"Compact (35% Status Bar)\":v===50?\"Half Status Bar (50%)\":v===75?\"Tall (75% Status Bar)\":\"Full Status Bar (100%)\";"
        f"var [fullscreenTopMargin,setFullscreenTopMargin]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.getFullscreenTopMarginPct==='function')return window.Android.getFullscreenTopMarginPct();"
        "var s=parseInt(localStorage.getItem('ag_fullscreen_top_margin_pct')||'',10);return topMarginOptions.indexOf(s)!==-1?s:50}catch(_){return 50}});"
        f"var onFullscreenTopMarginChange=(0,{react_id}.useCallback)(v=>{{"
        "var n=topMarginOptions.indexOf(v)!==-1?v:50;setFullscreenTopMargin(n);try{localStorage.setItem('ag_fullscreen_top_margin_pct',String(n));"
        "if(window.Android&&typeof window.Android.setFullscreenTopMarginPct==='function')window.Android.setFullscreenTopMarginPct(n)}catch(_){}},[]);"
        f"var [isDoubleBackExit,setIsDoubleBackExit]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.isDoubleBackToExit==='function')return window.Android.isDoubleBackToExit();"
        "var s=localStorage.getItem('ag_double_back_exit');return s===null?!0:s==='true'}catch(_){return !0}});"
        f"var onDoubleBackExitToggle=(0,{react_id}.useCallback)(v=>{{"
        "setIsDoubleBackExit(v);try{localStorage.setItem('ag_double_back_exit',String(v));"
        "if(window.Android&&typeof window.Android.setDoubleBackToExit==='function')window.Android.setDoubleBackToExit(v)}catch(_){}},[]);"
        f"var [isLockHorizontal,setIsLockHorizontal]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.isLockHorizontal==='function')return window.Android.isLockHorizontal();"
        "var s=localStorage.getItem('ag_lock_horizontal');return s===null?!1:s==='true'}catch(_){return !1}});"
        f"var onLockHorizontalToggle=(0,{react_id}.useCallback)(v=>{{"
        "setIsLockHorizontal(v);try{localStorage.setItem('ag_lock_horizontal',String(v));"
        "if(window.Android&&typeof window.Android.setLockHorizontal==='function')window.Android.setLockHorizontal(v)}catch(_){}},[]);"
        f"var [isKeepScreenOn,setIsKeepScreenOn]=(0,{react_id}.useState)(()=>{{"
        "try{if(window.Android&&typeof window.Android.isKeepScreenOn==='function')return window.Android.isKeepScreenOn();"
        "var s=localStorage.getItem('ag_keep_screen_on');return s===null?!1:s==='true'}catch(_){return !1}});"
        f"var onKeepScreenOnToggle=(0,{react_id}.useCallback)(v=>{{"
        "setIsKeepScreenOn(v);try{localStorage.setItem('ag_keep_screen_on',String(v));"
        "if(window.Android&&typeof window.Android.setKeepScreenOn==='function')window.Android.setKeepScreenOn(v)}catch(_){}},[]);"
        + orig_hook
    )

    # Detect switch and setting item components dynamically (fail if not found)
    item_comp = None
    switch_comp = None
    pos = 0
    while True:
        re_idx = content.find("rightElement:", pos)
        if re_idx == -1:
            break
        re_window = content[max(0, re_idx - 220):min(len(content), re_idx + 180)]
        item_m = re.search(
            r'([A-Za-z0-9_$]+)\.createElement\(([A-Za-z0-9_$]+),\{label:[^}]{0,250}rightElement:',
            re_window,
        )
        sw_m = re.search(
            r'rightElement:([A-Za-z0-9_$]+)\.createElement\(([A-Za-z0-9_$]+),\{checked:',
            re_window,
        )
        if item_m and sw_m:
            item_comp = item_m.group(2)
            switch_comp = sw_m.group(2)
            break
        pos = re_idx + len("rightElement:")

    if not item_comp or not switch_comp:
        print("[web-patch] failed to detect SettingItem / Switch components", file=sys.stderr)
        return False

    select_m = re.search(
        r'([A-Za-z0-9_$]+)\.createElement\(([A-Za-z0-9_$]+),\{label:"Font size"',
        content[max(0, theme_idx - 100):min(len(content), theme_idx + 1500)],
    )
    if not select_m:
        print("[web-patch] failed to detect Select dropdown component (GU)", file=sys.stderr)
        return False
    select_comp = select_m.group(2)

    orig_theme = theme_match.group(0)
    injected_theme = (
        orig_theme
        + f',{react_id}.createElement({item_comp},{{label:"Desktop Mode",description:"Use desktop viewport and user agent for the workspace",'
        + f'rightElement:{react_id}.createElement({switch_comp},{{checked:isDesktop,onCheckedChange:onDesktopToggle}})}})'
        + f',{react_id}.createElement({item_comp},{{label:"Ultra Desktop Mode",description:"Wide PC-like desktop workspace (1080px portrait / customizable wide landscape) with scaled-down elements",'
        + f'rightElement:{react_id}.createElement({switch_comp},{{checked:isUltraDesktop,onCheckedChange:onUltraDesktopToggle}})}})'
        + f',{react_id}.createElement({item_comp},{{label:"Ultra Desktop: Fixed Zoom",description:"Lock zoom while typing prompts (ON = fixed, OFF = auto-zoom & pinch zoom)",'
        + f'rightElement:{react_id}.createElement({switch_comp},{{checked:isUltraDesktopFixedZoom,onCheckedChange:onUltraDesktopFixedZoomToggle}})}})'
        + f',{react_id}.createElement({select_comp},{{label:"Ultra Desktop: Landscape Width",description:"Landscape viewport width (portrait stays 1080px). Larger = smaller, wider PC UI.",'
        + 'value:resolveUltraWidth(ultraDesktopWidth),options:ultraWidthOptions,displayResolver:resolveUltraWidth,onSelect:onUltraDesktopWidthChange,nativeOnMobile:!0})'
        + f',{react_id}.createElement({select_comp},{{label:"Fullscreen Mode",description:"Hide system bars or keep status bar visible while hiding bottom navigation bar",'
        + 'value:resolveFullscreenStyle(fullscreenStyle),options:fullscreenStyleOptions,displayResolver:resolveFullscreenStyle,onSelect:onFullscreenStyleChange,nativeOnMobile:!0})'
        + f',{react_id}.createElement({select_comp},{{label:"Fullscreen: Top Safe Margin",description:"Shift header down in Full Immersive mode to clear tempered glass borders (Portrait & Landscape)",'
        + 'value:resolveTopMargin(fullscreenTopMargin),options:topMarginOptions,displayResolver:resolveTopMargin,onSelect:onFullscreenTopMarginChange,nativeOnMobile:!0})'
        + f',{react_id}.createElement({item_comp},{{label:"Double-Back to Exit",description:"Require pressing or swiping Back twice within 2s to exit the app",'
        + f'rightElement:{react_id}.createElement({switch_comp},{{checked:isDoubleBackExit,onCheckedChange:onDoubleBackExitToggle}})}})'
        + f',{react_id}.createElement({item_comp},{{label:"Lock Horizontal",description:"Open and lock the app in landscape orientation (game-like startup)",'
        + f'rightElement:{react_id}.createElement({switch_comp},{{checked:isLockHorizontal,onCheckedChange:onLockHorizontalToggle}})}})'
        + f',{react_id}.createElement({item_comp},{{label:"Keep Screen On",description:"Keep the device screen awake while Antigravity is open",'
        + f'rightElement:{react_id}.createElement({switch_comp},{{checked:isKeepScreenOn,onCheckedChange:onKeepScreenOnToggle}})}})'
    )

    content = content.replace(orig_hook, injected_hook, 1)
    content = content.replace(orig_theme, injected_theme, 1)

    with open(file_path, "w", encoding="utf-8") as f:
        f.write(content)

    print("[web-patch] Successfully patched Desktop Mode, Ultra Desktop Mode, Fixed Zoom, Landscape Width, Fullscreen Style, Top Safe Margin, Double-Back, Lock Horizontal, and Keep Screen On into main.js")
    return True

if __name__ == "__main__":
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "main.js")
    if not patch_main(path):
        sys.exit(1)
