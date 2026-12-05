#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Button {
    Left,
    Right,
    Middle,
    Other,
}

pub enum Input {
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
