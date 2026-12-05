//! Physical positions on the desktop keyboard. These names are the web scene's
//! KeyboardEvent.code identifiers, independent of the user's language and IME.

const NUMBER_ROW: &[&str] = &[
    "Escape",
    "Digit1",
    "Digit2",
    "Digit3",
    "Digit4",
    "Digit5",
    "Digit6",
    "Digit7",
    "Digit8",
    "Digit9",
    "Digit0",
    "Minus",
    "Equal",
    "Backspace",
];
const TOP_ROW: &[&str] = &[
    "Tab",
    "KeyQ",
    "KeyW",
    "KeyE",
    "KeyR",
    "KeyT",
    "KeyY",
    "KeyU",
    "KeyI",
    "KeyO",
    "KeyP",
    "BracketLeft",
    "BracketRight",
    "Enter",
];
const HOME_ROW: &[&str] = &[
    "ControlLeft",
    "KeyA",
    "KeyS",
    "KeyD",
    "KeyF",
    "KeyG",
    "KeyH",
    "KeyJ",
    "KeyK",
    "KeyL",
    "Semicolon",
    "Quote",
    "Backquote",
];
const BOTTOM_ROW: &[&str] = &[
    "ShiftLeft",
    "Backslash",
    "KeyZ",
    "KeyX",
    "KeyC",
    "KeyV",
    "KeyB",
    "KeyN",
    "KeyM",
    "Comma",
    "Period",
    "Slash",
    "ShiftRight",
    "NumpadMultiply",
    "AltLeft",
    "Space",
    "CapsLock",
];
const FUNCTION_KEYS: &[&str] = &[
    "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "F13", "F14", "F15",
    "F16", "F17", "F18", "F19", "F20", "F21", "F22", "F23", "F24",
];
const KEYPAD: &[&str] = &[
    "Numpad7",
    "Numpad8",
    "Numpad9",
    "NumpadSubtract",
    "Numpad4",
    "Numpad5",
    "Numpad6",
    "NumpadAdd",
    "Numpad1",
    "Numpad2",
    "Numpad3",
    "Numpad0",
    "NumpadDecimal",
];

// Set 1 assigns the navigation cluster the same positions as the keypad, with
// an E0 prefix. Empty positions belong exclusively to keypad operators.
const NAVIGATION: &[&str] = &[
    "Home",
    "ArrowUp",
    "PageUp",
    "",
    "ArrowLeft",
    "",
    "ArrowRight",
    "",
    "End",
    "ArrowDown",
    "PageDown",
    "Insert",
    "Delete",
];

pub fn code(scan: u16, extended: bool, vk: u16) -> Option<&'static str> {
    if vk == 0x13 {
        return Some("Pause");
    }
    if vk == 0x90 {
        return Some("NumLock");
    }
    let n = usize::from(scan);
    let name = match (extended, n) {
        (false, 1..=14) => NUMBER_ROW[n - 1],
        (false, 15..=28) => TOP_ROW[n - 15],
        (false, 29..=41) => HOME_ROW[n - 29],
        (false, 42..=58) => BOTTOM_ROW[n - 42],
        (false, 59..=68) => FUNCTION_KEYS[n - 59],
        (false, 70) => "ScrollLock",
        (false, 71..=83) => KEYPAD[n - 71],
        (false, 86) => "IntlBackslash",
        (false, 87..=88) => FUNCTION_KEYS[n - 87 + 10],
        (false, 89) => "NumpadEqual",
        (false, 100..=110) => FUNCTION_KEYS[n - 100 + 12],
        (false, 118) => "F24",
        (true, 71..=83) => NAVIGATION[n - 71],
        (true, 28) => "NumpadEnter",
        (true, 29) => "ControlRight",
        (true, 53) => "NumpadDivide",
        (true, 55) => "PrintScreen",
        (true, 56) => "AltRight",
        (true, 91) => "MetaLeft",
        (true, 92) => "MetaRight",
        (true, 93) => "ContextMenu",
        _ => return None,
    };
    (!name.is_empty()).then_some(name)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rows_and_overlapping_hardware_positions() {
        for (scan, base, ext) in [
            (28, "Enter", "NumpadEnter"),
            (29, "ControlLeft", "ControlRight"),
            (56, "AltLeft", "AltRight"),
            (71, "Numpad7", "Home"),
            (83, "NumpadDecimal", "Delete"),
        ] {
            assert_eq!(code(scan, false, 0), Some(base));
            assert_eq!(code(scan, true, 0), Some(ext));
        }
        for (scan, expected) in [
            (1, "Escape"),
            (11, "Digit0"),
            (16, "KeyQ"),
            (30, "KeyA"),
            (44, "KeyZ"),
            (68, "F10"),
            (87, "F11"),
            (100, "F13"),
            (110, "F23"),
            (118, "F24"),
        ] {
            assert_eq!(code(scan, false, 0), Some(expected));
        }
        assert_eq!(code(69, false, 0x13), Some("Pause"));
        assert_eq!(code(69, true, 0x90), Some("NumLock"));
        assert_eq!(code(76, true, 0), None);
        assert_eq!(code(42, true, 0), None);
        assert_eq!(code(0xffff, false, 0), None);
    }
}
