import Foundation

@main
struct PlaybackTests {
    static func main() {
        var monitor = PlaybackMonitor()
        let player = "notification-only"
        precondition(monitor.notification("Playing", from: player) == .play)
        precondition(monitor.notification("Changing", from: player) == nil)
        for _ in 0..<6 { precondition(monitor.sample(false, for: player, current: true) == nil) }
        precondition(monitor.sample(true, for: player, current: true) == nil)
        for output in [false, false, nil, false, true, false, false] as [Bool?] {
            precondition(monitor.sample(output, for: player, current: true) == nil)
        }
        precondition(monitor.sample(false, for: player, current: true) == .pause)
        precondition(monitor.sample(true, for: player, current: false) == .play)
        precondition(monitor.notification("Paused", from: player) == .pause)
        precondition(monitor.sample(true, for: player, current: false) == nil)
        precondition(monitor.sample(true, for: "other", current: false) == .play)
        precondition(monitor.notification("playing", from: player) == .play)
        precondition(monitor.notification("Stopped", from: player) == .pause)
        monitor.exited(player)
        precondition(monitor.sample(true, for: player, current: false) == .play)
        // Model the desktop timer (30 Hz) with the worst polling alignment:
        // playback stops immediately after a positive sample.
        var nextCheck = PlaybackMonitor.activeInterval
        var detected: Double?
        for tick in 1...30 {
            let now = Double(tick) / 30
            guard now >= nextCheck else { continue }
            if monitor.sample(false, for: player, current: true) == .pause {
                detected = now
                break
            }
            nextCheck = now + PlaybackMonitor.activeInterval
        }
        precondition((0.2...0.4).contains(detected ?? 0))
        precondition(monitor.sample(true, for: player, current: false) == .play)
        precondition(monitor.notification("Pause", from: player) == .pause)
        precondition(monitor.sample(true, for: player, current: false) == nil)
        let cloud = "com.netease.163music"
        precondition(monitor.sample(true, for:cloud, current:false, controlPlaying:true) == .play)
        precondition(monitor.sample(true, for:cloud, current:true, controlPlaying:false) == .pause)
        for _ in 0..<40 {
            precondition(monitor.sample(true, for:cloud, current:false, controlPlaying:false) == nil)
        }
        precondition(monitor.sample(true, for:cloud, current:false, controlPlaying:true) == .play)
        precondition(monitor.sample(true, for:cloud, current:true, controlPlaying:nil) == nil)
        precondition(monitor.sample(true, for:cloud, current:true, controlPlaying:false) == .pause)
        precondition(monitor.sample(true, for:cloud, current:false, controlPlaying:nil) == .play)
        print("30 Hz output loss detected after", detected!, "seconds")
        print("Playback notifications, interruptions, recovery and explicit pause passed.")
    }
}
