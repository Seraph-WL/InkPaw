// Physical desktop coordinates, including monitors left of or above the primary display.
#[derive(Clone, Copy, Debug)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Rect {
    fn contains(self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
    }

    fn overlap(self, other: Rect) -> f64 {
        let width = (self.x + self.w).min(other.x + other.w) - self.x.max(other.x);
        let height = (self.y + self.h).min(other.y + other.h) - self.y.max(other.y);
        width.max(0.) * height.max(0.)
    }

    fn center_distance(self, other: Rect) -> f64 {
        let (cx, cy) = (self.x + self.w / 2., self.y + self.h / 2.);
        let dx = cx - cx.clamp(other.x, other.x + other.w);
        let dy = cy - cy.clamp(other.y, other.y + other.h);
        dx * dx + dy * dy
    }
}

// Choose the screen with the most pet pixels, then the nearest for a disconnected screen.
pub fn best_screen(frame: Rect, screens: &[Rect]) -> Option<usize> {
    screens.iter().enumerate().max_by(|(_, a), (_, b)| {
        frame.overlap(**a).total_cmp(&frame.overlap(**b))
            .then_with(|| frame.center_distance(**b).total_cmp(&frame.center_distance(**a)))
    }).map(|(i, _)| i)
}

pub fn origin(frame: Rect, screens: &[Rect]) -> (i32, i32) {
    let keep = [0.2, 0.5, 0.8].iter().all(|dx| [0.2, 0.5, 0.8].iter().all(|dy|
        screens.iter().any(|s| s.contains(frame.x + frame.w * dx, frame.y + frame.h * dy))));
    let point = if keep { (frame.x, frame.y) }
        else if let Some(i) = best_screen(frame, screens) {
            let s = screens[i];
            (frame.x.min(s.x + s.w - frame.w).max(s.x), frame.y.min(s.y + s.h - frame.h).max(s.y))
        } else { (frame.x, frame.y) };
    (point.0.round() as i32, point.1.round() as i32)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn rect(x: f64, y: f64, w: f64, h: f64) -> Rect { Rect { x, y, w, h } }
    #[test]
    fn cropped_window_and_disconnected_monitor() {
        let a = rect(0., 0., 1512., 900.);
        let b = rect(-1301., -1440., 3440., 1440.);
        let cropped = rect(1501., 388., 324., 332.);
        assert_eq!(origin(cropped, &[a, b]), (1188, 388));
        let external = rect(-1200., -1300., 486., 498.);
        assert_eq!(origin(external, &[a, b]), (-1200, -1300));
        assert_eq!(origin(external, &[a]), (0, 0));
        assert_eq!(origin(cropped, &[]), (1501, 388));
    }
    #[test]
    fn contiguous_screens_and_gap() {
        let a = rect(0., 0., 1920., 1080.);
        let frame = rect(1750., 200., 360., 368.);
        assert_eq!(origin(frame, &[a, rect(1920., 0., 1920., 1080.)]), (1750, 200));
        assert_eq!(origin(frame, &[a, rect(2100., 0., 1920., 1080.)]), (1560, 200));
        assert_eq!(origin(rect(-60., 0., 360., 368.), &[a]), (-60, 0));
    }
}
