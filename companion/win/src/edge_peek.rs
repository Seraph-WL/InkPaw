//! Edge peeking is temporary. Only a completed move back onto the desktop
//! changes the saved origin, including when the source display was removed.
use super::display_placement::{self, Rect, Side};
use super::{host, js_to, monitor_rect, panels, refresh_menu, save_origin, update_click_targets, window_size,
            AppHandle, Drag, Hit, Manager, Monitor, PhysicalPosition, WebviewWindow, PANEL};

#[derive(Clone, Copy)]
pub(super) struct Peek {
    pub side: Side,
    pub desktop_origin: (i32, i32),
    pub automatic: bool,
}

impl Peek {
    pub fn script(self) -> &'static str {
        match self.side {
            Side::Left => "cat.peek('left')",
            Side::Right => "cat.peek('right')",
        }
    }
}

fn frame(view: &WebviewWindow, position: (i32, i32)) -> Option<Rect> {
    let size = view.outer_size().ok()?;
    Some(Rect { x: position.0.into(), y: position.1.into(), w: size.width.into(), h: size.height.into() })
}

fn place(app: &AppHandle, view: &WebviewWindow, monitor: &Monitor, side: Side, point: (i32, i32)) {
    let area = monitor_rect(monitor);
    let dpi = monitor.scale_factor();
    let size = window_size(host(app).scale()).to_physical::<u32>(dpi);
    let frame = Rect { x: point.0.into(), y: point.1.into(), w: size.width.into(), h: size.height.into() };
    let occupied = panels(app).into_iter().filter_map(|(id, other)| {
        if id == view.label() || host(app).cats.get(id)?.peek?.side != side { return None; }
        if other.current_monitor().ok()??.position() != monitor.position() { return None; }
        Some(other.outer_position().ok()?.y.into())
    }).collect::<Vec<_>>();
    let (x, y) = display_placement::peek_origin(frame, area, side, dpi, &occupied);
    let _ = view.set_position(PhysicalPosition::new(x, y));
}

pub(super) fn realign(app: &AppHandle, view: &WebviewWindow) -> bool {
    let Some(peek) = host(app).cats.get(view.label()).and_then(|p| p.peek) else { return false };
    let Ok(point) = view.outer_position() else { return false };
    let monitor = view.current_monitor().ok().flatten().or_else(|| {
        let rect = frame(view, (point.x, point.y))?;
        let monitors = app.available_monitors().ok()?;
        let screens = monitors.iter().map(monitor_rect).collect::<Vec<_>>();
        Some(monitors[display_placement::best_screen(rect, &screens)?].clone())
    });
    let Some(monitor) = monitor else { return false };
    place(app, view, &monitor, peek.side, (point.x, point.y));
    true
}

fn set(app: &AppHandle, label: &'static str, peek: Option<Peek>) {
    {
        let mut h = host(app);
        let Some(cat) = h.cats.get_mut(label) else { return };
        cat.hit = Hit::None;
        cat.last_cursor = None;
        cat.peek = peek;
    }
    update_click_targets(app);
    js_to(app, label, peek.map(Peek::script).unwrap_or("cat.peek(null)"));
    refresh_menu(app);
}

fn enter(app: &AppHandle, label: &'static str, view: &WebviewWindow, automatic: bool) {
    {
        let h = host(app);
        if (label == PANEL && h.onboarding) || h.cats.get(label).is_none_or(|p| p.peek.is_some())
            || h.drag.as_ref().is_some_and(|d| d.label == label) { return; }
    }
    let Ok(point) = view.outer_position() else { return };
    let Ok(Some(monitor)) = view.current_monitor() else { return };
    let desktop_origin = (point.x, point.y);
    let Some(rect) = frame(view, desktop_origin) else { return };
    let area = monitor_rect(&monitor);
    let side = if rect.x + rect.w / 2. < area.x + area.w / 2. { Side::Left } else { Side::Right };
    place(app, view, &monitor, side, desktop_origin);
    set(app, label, Some(Peek { side, desktop_origin, automatic }));
}

fn reachable(app: &AppHandle, view: &WebviewWindow, point: (i32, i32)) -> (i32, i32) {
    let Some(mut rect) = frame(view, point) else { return point };
    let monitors = app.available_monitors().unwrap_or_default();
    let screens: Vec<_> = monitors.iter().map(monitor_rect).collect();
    if let Some(i) = display_placement::best_screen(rect, &screens) {
        let size = window_size(host(app).scale()).to_physical::<u32>(monitors[i].scale_factor());
        rect.w = size.width.into();
        rect.h = size.height.into();
    }
    display_placement::origin(rect, &screens)
}

pub(super) fn leave(app: &AppHandle, label: &'static str, restore: bool) {
    let Some(previous) = host(app).cats.get(label).and_then(|p| p.peek) else { return };
    if restore {
        if let Some(view) = app.get_webview_window(label) {
            let (x, y) = reachable(app, &view, previous.desktop_origin);
            let _ = view.set_position(PhysicalPosition::new(x, y));
        }
    }
    set(app, label, None);
}

pub(super) fn finish_move(app: &AppHandle, drag: &Drag, pointer: Option<(f64, f64)>) {
    let Some(view) = app.get_webview_window(drag.label) else { return };
    if drag.hit == Hit::Peek {
        leave(app, drag.label, false);
    } else if let (Some(pointer), Some(rect)) = (pointer, frame(&view, drag.last)) {
        let monitors = app.available_monitors().unwrap_or_default();
        let screens: Vec<_> = monitors.iter().map(monitor_rect).collect();
        let edge = display_placement::snap(rect, pointer, &screens, |i| monitors[i].scale_factor());
        if let Some((i, side)) = edge.filter(|_| drag.label != PANEL || !host(app).onboarding) {
            place(app, &view, &monitors[i], side, drag.last);
            set(app, drag.label, Some(Peek { side, desktop_origin: drag.origin, automatic: false }));
            return;
        }
    }
    let pos = reachable(app, &view, drag.last);
    let _ = view.set_position(PhysicalPosition::new(pos.0, pos.1));
    save_origin(app, drag.label, pos);
}

pub(super) fn toggle(app: &AppHandle) {
    let restore = host(app).cats.values().any(|p| p.peek.is_some());
    for (label, view) in panels(app) {
        if restore { leave(app, label, true); }
        else { enter(app, label, &view, false); }
    }
}

impl super::Cat {
    fn reconcile_fullscreen(&mut self, active: bool) -> Option<bool> {
        if active == self.fullscreen_peek_active { return None; }
        // A manual dismissal is sticky until the display leaves fullscreen.
        self.fullscreen_peek_active = active;
        (active || self.peek.is_some_and(|p| p.automatic)).then_some(active)
    }
}

#[cfg(windows)]
pub(super) fn fullscreen(app: &AppHandle, covered: &std::collections::HashSet<&'static str>, enabled: bool) {
    let changes: Vec<_> = {
        let mut h = host(app);
        let captured = h.petting.or_else(|| h.drag.as_ref().map(|d| d.label));
        h.cats.iter_mut().filter_map(|(&label, cat)| {
            let active = enabled && covered.contains(label);
            if Some(label) == captured { return None; }
            cat.reconcile_fullscreen(active).map(|next| (label, next))
        }).collect()
    };
    for (label, active) in changes {
        if active {
            if let Some(view) = app.get_webview_window(label) { enter(app, label, &view, true); }
        } else { leave(app, label, true); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Cat;

    #[test]
    fn fullscreen_only_restores_automatic_peeks() {
        let mut cat = Cat::default();
        let peek = Peek { side: Side::Right, desktop_origin: (-380, 600), automatic: true };
        assert_eq!(cat.reconcile_fullscreen(true), Some(true));
        cat.peek = Some(peek);
        assert_eq!(cat.reconcile_fullscreen(false), Some(false));
        cat.peek = Some(Peek { automatic: false, ..peek });
        cat.reconcile_fullscreen(true);
        assert_eq!(cat.reconcile_fullscreen(false), None);
        cat.reconcile_fullscreen(true);
        cat.peek = None;
        assert_eq!(cat.reconcile_fullscreen(true), None);
        assert_eq!(cat.reconcile_fullscreen(false), None);
        assert_eq!(cat.reconcile_fullscreen(true), Some(true));
    }
}
