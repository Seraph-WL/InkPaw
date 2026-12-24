import Foundation

// Player notifications are explicit. CoreAudio reports whether a particular
// process owns an active output stream, which may belong to a helper instead.
struct PlaybackMonitor {
    enum Event { case play, pause }
    // Only the current player's output flag needs fast checks. Keep app
    // discovery and slower position queries off this path.
    static let activeInterval = 0.10
    static let discoveryInterval = 2.0
    private var explicitlyPaused = Set<String>()
    private var outputPlayer: String?
    private var quietChecks = 0

    mutating func notification(_ status: String, from player: String) -> Event? {
        switch status.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
        case "playing":
            confirmedPlaying(player)
            return .play
        case "paused", "stopped", "pause", "stop":
            explicitlyPaused.insert(player)
            if outputPlayer == player { outputPlayer = nil }
            return .pause
        default:
            return nil // seeking, buffering, track changes
        }
    }

    mutating func confirmedPlaying(_ player: String) {
        explicitlyPaused.remove(player)
        if outputPlayer != player { outputPlayer = nil }
        quietChecks = 0
    }

    mutating func exited(_ player: String) {
        explicitlyPaused.remove(player)
        if outputPlayer == player { outputPlayer = nil }
    }

    mutating func sample(_ output: Bool?, for player: String, current: Bool, controlPlaying: Bool? = nil) -> Event? {
        // The menu is a live sample, not a notification. A paused snapshot
        // must not latch if the player later rebuilds its menu or access ends.
        if let playing = controlPlaying {
            if playing {
                confirmedPlaying(player)
                if output == true { outputPlayer = player }
                return current ? nil : .play
            }
            if outputPlayer == player { outputPlayer = nil }
            return current ? .pause : nil
        }
        if !current {
            guard output == true, !explicitlyPaused.contains(player) else { return nil }
            outputPlayer = player
            quietChecks = 0
            return .play
        }
        if output == true { outputPlayer = player }
        guard output == false, outputPlayer == player else {
            quietChecks = 0
            return nil
        }
        // Allow output-device handoff. A pause inferred from silence must
        // never block rediscovery on the next positive output sample.
        quietChecks += 1
        guard quietChecks >= 3 else { return nil }
        outputPlayer = nil
        return .pause
    }
}
