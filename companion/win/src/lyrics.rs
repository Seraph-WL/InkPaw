// Timestamps are relative to the start of the track, in seconds.
pub fn parse(lrc: &str) -> Vec<(f64, String)> {
    let mut lines = Vec::new();
    for row in lrc.lines() {
        let mut rest = row;
        let mut times = Vec::new();
        while let Some((tag, tail)) = rest.strip_prefix('[').and_then(|s| s.split_once(']')) {
            let Some((m, s)) = tag.split_once(':') else {
                break;
            };
            let (Ok(m), Ok(s)) = (m.parse::<u32>(), s.parse::<f64>()) else {
                break;
            };
            if m > 999 || !(0.0..60.0).contains(&s) {
                break;
            }
            times.push((m * 60) as f64 + s);
            rest = tail;
            if times.len() >= 32 {
                break;
            }
        }
        let text: String = rest.trim().chars().take(300).collect();
        for t in times {
            lines.push((t, text.clone()));
            if lines.len() == 1000 {
                break;
            }
        }
        if lines.len() == 1000 {
            break;
        }
    }
    if !lines.iter().any(|(_, s)| !s.is_empty()) {
        return vec![];
    }
    lines.sort_by(|a, b| a.0.total_cmp(&b.0));
    lines
}

#[test]
fn timed_lines() {
    assert_eq!(
        parse("[ar:A]\r\n[00:12.50][00:01.125] 月\n[1:00]灯\n[00:62]X"),
        vec![
            (1.125, "月".into()),
            (12.5, "月".into()),
            (60.0, "灯".into())
        ]
    );
    assert!(parse("[00:01.00]\nplain lyrics\n[0:NaN]X").is_empty());
}
