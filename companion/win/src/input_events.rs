#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Button {
    Left,
    Right,
    Middle,
    Other,
}

pub enum Input {
    Rhythm {
        left: bool,
        captured_ms: u128,
    },
    ToggleVisibility,
    Key {
        id: u32,
        vk: u16,
        code: Option<&'static str>,
        down: bool,
        captured_ms: u128,
    },
    Button {
        button: Button,
        down: bool,
    },
    Wheel(f64),
}

// In rhythm mode only the keyboard half and beat time leave the Raw Input callback.
// Track currently depressed switches just long enough to discard auto-repeat.
#[derive(Default)]
pub struct Rhythm {
    pressed: std::collections::HashSet<u32>,
    shortcut: Option<(u32, [bool; 4])>,
}

impl Rhythm {
    pub fn with_shortcut(code: &str, modifiers: [bool; 4]) -> Self {
        // Resolve the user's configured shortcut once, independently of any input.
        let id = (1..=0x17f)
            .find(|&id| crate::keymap::code((id & 255) as u16, id > 255, 0) == Some(code));
        Self {
            shortcut: id.map(|id| (id, modifiers)),
            ..Self::default()
        }
    }

    pub fn event(&mut self, scan: u16, flags: u16, captured_ms: u128) -> Option<Input> {
        let extended = flags & 2 != 0;
        if scan == 0 || scan >= 255 || (extended && matches!(scan, 42 | 54)) {
            return None;
        }
        let id = u32::from(scan) | if extended { 256 } else { 0 };
        let down = flags & 1 == 0;
        if down {
            if !self.pressed.insert(id) {
                return None;
            }
            let modifiers = [(29, 0x11d), (56, 0x138), (42, 54), (0x15b, 0x15c)]
                .map(|(a, b)| self.pressed.contains(&a) || self.pressed.contains(&b));
            if self.shortcut == Some((id, modifiers)) {
                return Some(Input::ToggleVisibility);
            }
        } else {
            self.pressed.remove(&id);
            return None;
        }
        let left = if extended {
            scan == 91
        } else {
            matches!(scan,1..=6|15..=20|29..=34|41..=42|44..=48|56|58..=63|86)
        };
        Some(Input::Rhythm { left, captured_ms })
    }
}

// Windows Raw Input make codes can share a position between clusters. Use the
// full physical identity to pair a release with the correct pressed key.
pub fn keyboard(scan: u16, flags: u16, vk: u16, captured_ms: u128) -> Option<Input> {
    let extended = flags & 2 != 0;
    if scan == 0 || scan == 255 || vk == 0 || vk >= 255 {
        return None;
    }
    let shift = matches!(scan, 42 | 54);
    if (extended && shift) || (vk == 0x10 && !shift) || (flags & 4 != 0 && vk != 0x13) {
        return None;
    }
    let code = crate::keymap::code(scan, extended, vk);
    let id = match vk {
        0x13 => 0x245,
        0x90 => 0x145,
        _ => u32::from(scan) | if extended { 256 } else { 0 },
    };
    let vk = match code {
        Some("ShiftLeft") => 0xa0,
        Some("ShiftRight") => 0xa1,
        Some("ControlLeft") => 0xa2,
        Some("ControlRight") => 0xa3,
        Some("AltLeft") => 0xa4,
        Some("AltRight") => 0xa5,
        _ => vk,
    };
    Some(Input::Key {
        id,
        vk,
        code,
        down: flags & 1 == 0,
        captured_ms,
    })
}

pub fn mouse(flags: u16, data: u16, mut send: impl FnMut(Input)) {
    if flags == 0 {
        return;
    }
    // The low ten usButtonFlags bits are five adjacent down/up pairs.
    let buttons = [
        Button::Left,
        Button::Right,
        Button::Middle,
        Button::Other,
        Button::Other,
    ];
    for (index, button) in buttons.into_iter().enumerate() {
        let pair = (flags >> (2 * index)) & 3;
        if pair & 1 != 0 {
            send(Input::Button { button, down: true });
        }
        if pair & 2 != 0 {
            send(Input::Button {
                button,
                down: false,
            });
        }
    }
    if flags & 0x400 != 0 {
        send(Input::Wheel(f64::from(data as i16) / 120.));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rhythm_never_emits_exact_keys() {
        let mut rhythm = Rhythm::with_shortcut("F12", [true, true, false, false]);
        for (scan, left) in [
            (16, true),
            (30, true),
            (33, true),
            (36, false),
            (25, false),
            (50, false),
            (79, false),
        ] {
            assert!(matches!(rhythm.event(scan,0,0), Some(Input::Rhythm{left:l,..}) if l == left));
            assert!(rhythm.event(scan, 0, 1).is_none());
            assert!(rhythm.event(scan, 1, 2).is_none());
        }
        rhythm.event(29, 0, 3);
        rhythm.event(56, 0, 4);
        assert!(matches!(
            rhythm.event(88, 0, 5),
            Some(Input::ToggleVisibility)
        ));
    }
    #[test]
    fn overlapping_same_side_keys_produce_independent_beats() {
        let mut rhythm = Rhythm::default();
        for (scan, at) in [(30, 1), (31, 2)] {
            assert!(matches!(
                rhythm.event(scan, 0, at),
                Some(Input::Rhythm { left: true, captured_ms }) if captured_ms == at
            ));
        }
        assert!(rhythm.event(30, 1, 3).is_none());
        assert!(rhythm.event(31, 0, 4).is_none());
        assert!(rhythm.event(30, 0, 5).is_some());
    }
    #[test]
    fn modifiers_and_overrun_reports() {
        for (scan, flags, vk, code, side) in [
            (29, 0, 17, "ControlLeft", 0xa2),
            (29, 2, 17, "ControlRight", 0xa3),
            (56, 0, 18, "AltLeft", 0xa4),
            (56, 2, 18, "AltRight", 0xa5),
            (42, 0, 16, "ShiftLeft", 0xa0),
            (54, 0, 16, "ShiftRight", 0xa1),
        ] {
            let Some(Input::Key {
                id,
                vk: actual,
                code: Some(key),
                down: true,
                ..
            }) = keyboard(scan, flags, vk, 25)
            else {
                panic!()
            };
            let Some(Input::Key {
                id: released,
                down: false,
                captured_ms: 26,
                ..
            }) = keyboard(scan, flags | 1, vk, 26)
            else {
                panic!()
            };
            assert_eq!((key, actual, id), (code, side, released));
        }
        assert!(keyboard(42, 2, 16, 0).is_none());
        assert!(keyboard(79, 0, 16, 0).is_none());
        assert!(keyboard(255, 0, 0, 0).is_none());
    }
    #[test]
    fn combined_mouse_and_signed_wheel_report() {
        let mut results = Vec::new();
        mouse(0x400 | 1 | 8 | 16 | 256, (-60i16) as u16, |event| {
            results.push(event)
        });
        assert!(matches!(results.as_slice(),[
            Input::Button{button:Button::Left,down:true},
            Input::Button{button:Button::Right,down:false},
            Input::Button{button:Button::Middle,down:true},
            Input::Button{button:Button::Other,down:true},Input::Wheel(n)] if *n == -0.5));
        mouse(0, 0, |_| panic!("movement handled by window polling"));
    }
}
