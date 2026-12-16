// A new listening session starts blocked until its first successful focus check.
// The generation rejects delayed observations across a pause/resume cycle.
#[derive(Default, Clone, Copy, PartialEq, Eq)]
pub struct FocusGate {
    generation: u64,
    password: Option<bool>,
}

impl FocusGate {
    pub fn reset(&mut self) {
        self.generation = self.generation.wrapping_add(1);
        self.password = None;
    }

    pub fn secure(self) -> bool {
        self.password == Some(true)
    }

    pub fn blocked(self) -> bool {
        self.password != Some(false)
    }

    #[cfg(any(windows, test))]
    pub fn observe(&mut self, snapshot: Self, reading: Option<bool>) -> bool {
        if *self != snapshot || reading.is_none() || reading == self.password {
            return false;
        }
        self.generation = self.generation.wrapping_add(1);
        self.password = reading;
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_input_before_initial_check_or_on_stale_resume() {
        let mut gate = FocusGate::default();
        assert!(gate.blocked() && !gate.secure());
        assert!(!gate.observe(gate, None));
        let before = gate;
        gate.reset();
        assert!(!gate.observe(before, Some(false)));
        assert!(gate.blocked());
        assert!(gate.observe(gate, Some(false)));
        assert!(!gate.blocked());
    }

    #[test]
    fn failed_automation_does_not_release_a_password_field() {
        let mut gate = FocusGate::default();
        assert!(gate.observe(gate, Some(true)));
        assert!(!gate.observe(gate, None));
        assert!(gate.blocked() && gate.secure());
        assert!(gate.observe(gate, Some(false)));
        assert!(!gate.blocked() && !gate.secure());
    }
}
