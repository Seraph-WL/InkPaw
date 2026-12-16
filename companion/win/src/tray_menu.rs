//! Build a fresh native menu from a snapshot of the desktop and preferences.
//! The same model is used for both the tray and the pet's context menu.
use super::{language, Mode, Settings};
use serde_json::{json, Value};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Wry,
};

enum Entry {
    Action(&'static str, String),
    Check(String, String, bool),
    Group(&'static str, Vec<Entry>),
    Note(String),
    Divider,
}
use Entry::*;

fn action(id: &'static str, label: &str) -> Entry {
    Action(id, label.into())
}

fn change(key: &str, value: &Value, selected: bool, label: &str) -> Entry {
    Check(format!("set:{key}={value}"), label.into(), selected)
}

fn flag(label: &str, key: &str, enabled: bool) -> Entry {
    change(key, &json!(!enabled), enabled, label)
}

fn choices(label: &'static str, key: &str, active: Value, values: &[(&str, Value)]) -> Entry {
    let entries = values
        .iter()
        .map(|(text, value)| {
            let selected = if value.is_number() {
                active.as_f64() == value.as_f64()
            } else {
                &active == value
            };
            change(key, value, selected, text)
        })
        .collect();
    Group(label, entries)
}

fn strings(label: &'static str, key: &str, active: &str, values: &[(&str, &str)]) -> Entry {
    let values = values
        .iter()
        .map(|&(label, id)| (label, json!(id)))
        .collect::<Vec<_>>();
    choices(label, key, json!(active), &values)
}

fn appearance(s: &Settings, coats: &[(&str, Value)]) -> Entry {
    let mut look = vec![choices("选择猫咪", "coat", json!(s.coat), coats)];
    if matches!(s.coat.as_str(), "grey" | "orange") {
        let striped = s.pattern == "tabby" || (s.pattern == "auto" && s.coat == "orange");
        look.push(strings(
            "花纹",
            &format!("pattern.{}", s.coat),
            if striped { "tabby" } else { "solid" },
            &[("纯色", "solid"), ("虎斑条纹", "tabby")],
        ));
    }
    let sizes = [
        ("特小", 0.5),
        ("小", 0.7),
        ("中", 0.9),
        ("大", 1.1),
        ("特大", 1.35),
    ]
    .into_iter()
    .map(|(label, scale)| Check(format!("scale:{scale}"), label.into(), scale == s.scale))
    .collect();
    let three_d = s.style == "3d";
    look.extend([
        Group("大小", sizes),
        change(
            "style",
            &json!(if three_d { "2d" } else { "3d" }),
            three_d,
            "立体效果（3D）",
        ),
        Divider,
        strings(
            "眼睛颜色",
            "eyeColor",
            &s.eye,
            &[
                ("跟随毛色", "auto"),
                ("金色", "gold"),
                ("绿色", "green"),
                ("蓝色", "blue"),
                ("琥珀色", "amber"),
                ("鸳鸯眼（一蓝一金）", "odd"),
            ],
        ),
        strings(
            "眼睛高光",
            "eyeShine",
            &s.shine,
            &[("无", "none"), ("经典", "classic"), ("闪亮", "sparkle")],
        ),
        strings(
            "手套颜色",
            "gloves",
            &s.gloves,
            &[
                ("跟随毛色", "auto"),
                ("白色", "white"),
                ("黑色", "black"),
                ("粉色", "pink"),
            ],
        ),
        strings(
            "项圈",
            "collar",
            &s.collar,
            &[
                ("无", "none"),
                ("红色铃铛", "red"),
                ("蓝色铃铛", "blue"),
                ("粉色铃铛", "pink"),
                ("绿色铃铛", "green"),
            ],
        ),
        flag("腮红", "blush", s.blush),
        flag("胡须", "whiskers", s.whiskers),
        flag("节日装扮", "festival", s.festival),
    ]);
    Group("外观", look)
}

pub(super) fn build(app: &AppHandle, coats: &[(&str, Value)]) -> tauri::Result<Menu<Wry>> {
    let (s, hidden, timer, login, input, failed) = {
        let h = super::host(app);
        (
            h.settings(),
            h.manually_hidden,
            h.pomodoro,
            h.autostart,
            h.hook_ready,
            h.page_failed,
        )
    };
    let mode = match s.input_mode.as_str() {
        "paused" => "已暂停",
        "exact" => "精确键位",
        _ => "节奏反馈",
    };
    let summary = format!(
        "{} · {}",
        language::text(app, "墨爪"),
        language::text(app, mode)
    );
    let mut quick = vec![
        action("record", "拍一张动图（3 秒）"),
        action("home", "回到右下角"),
        Divider,
        appearance(&s, coats),
        Group(
            "桌面",
            vec![
                strings(
                    "键盘颜色",
                    "keyboardColor",
                    &s.keyboard_color,
                    &[
                        ("海蓝瓷白", "cream"),
                        ("松墨瓷白", "sage"),
                        ("黑灰", "dark"),
                        ("樱粉", "pink"),
                        ("薄荷", "mint"),
                    ],
                ),
                flag("鼠标线", "mouseCable", s.mouse_cable),
                flag("桌上的杯子（它会推下去）", "cup", s.cup),
                choices(
                    "透明度",
                    "opacity",
                    json!(s.opacity),
                    &[
                        ("不透明", json!(1.0)),
                        ("85%", json!(0.85)),
                        ("70%", json!(0.70)),
                        ("55%", json!(0.55)),
                    ],
                ),
            ],
        ),
        Group(
            "习性",
            vec![
                choices(
                    "多久睡着",
                    "sleepAfter",
                    json!(s.sleep_after),
                    &[
                        ("30 秒", json!(30)),
                        ("1 分钟", json!(60)),
                        ("3 分钟", json!(180)),
                        ("10 分钟", json!(600)),
                        ("不睡", json!(0)),
                    ],
                ),
                flag("声音（摸它时呼噜）", "sound", s.sound),
                action("settings", "调节反应…"),
            ],
        ),
        Group(
            "第二只猫",
            vec![
                Check("cat2".into(), "陪着它".into(), s.second_cat),
                choices("它的毛色", "cat2.coat", json!(s.coat2), coats),
                strings(
                    "怎么相处",
                    "pairMode",
                    &s.pair_mode,
                    &[
                        ("一起玩（各有键盘鼠标，会互相打闹）", "play"),
                        ("分工（一只打字，一只管鼠标）", "split"),
                    ],
                ),
            ],
        ),
    ];
    if super::DEV {
        quick.extend([
            Note("开机自启（开发模式不可用）".into()),
            Note("以管理员身份运行（开发模式不可用）".into()),
        ]);
    } else {
        quick.extend([
            Check("autostart".into(), "开机自启".into(), login == Mode::RunKey),
            Check(
                "admin".into(),
                "以管理员身份运行（游戏里也有按键反馈）".into(),
                s.run_as_admin,
            ),
        ]);
    }
    quick.extend([
        Divider,
        Note(format!(
            "墨爪键盘猫 {} · 离线版",
            app.package_info().version
        )),
    ]);
    let mut model = vec![
        Note(summary),
        action(
            "pause",
            if s.input_mode == "paused" {
                "恢复监听"
            } else {
                "暂停监听"
            },
        ),
        Divider,
        action("care", "养猫设置…"),
        action("stats", "今日陪伴手账…"),
        Check(
            "pomodoro".into(),
            if timer {
                "结束番茄钟"
            } else {
                "开始番茄钟"
            }
            .into(),
            timer,
        ),
        Group("桌宠快捷设置", quick),
        Divider,
        flag("穿透（按住 Alt 临时解锁）", "clickThrough", s.click_through),
        action(
            "visibility",
            if hidden {
                "显示桌宠"
            } else {
                "隐藏桌宠"
            },
        ),
    ];
    if !input && !super::DEV {
        model.push(Note("键盘监听未启动（详见 log.txt）".into()));
    }
    if failed {
        model.push(Note("猫的页面未加载（详见 log.txt）".into()));
    }
    model.extend([Divider, action("quit", "退出墨爪键盘猫")]);

    let menu = Menu::new(app)?;
    for item in model {
        menu.append(&render(app, item)?)?;
    }
    Ok(menu)
}

fn render(app: &AppHandle, entry: Entry) -> tauri::Result<tauri::menu::MenuItemKind<Wry>> {
    use tauri::menu::IsMenuItem;
    let label = |s: &str| language::text(app, s);
    let accelerator = None::<&str>;
    Ok(match entry {
        Action(id, text) => MenuItem::with_id(app, id, label(&text), true, accelerator)?.kind(),
        Check(id, text, on) => {
            CheckMenuItem::with_id(app, id, label(&text), true, on, accelerator)?.kind()
        }
        Note(text) => MenuItem::new(app, label(&text), false, accelerator)?.kind(),
        Divider => PredefinedMenuItem::separator(app)?.kind(),
        Group(text, entries) => {
            let parent = Submenu::new(app, label(text), true)?;
            for child in entries {
                parent.append(&render(app, child)?)?;
            }
            parent.kind()
        }
    })
}
