import AppKit
import Carbon.HIToolbox
import CoreAudio

// Only the registered shortcut stays active while the input tap is detached.
@MainActor
final class CompanionLinks {
    private unowned let host: AppDelegate
    private var hotKey: EventHotKeyRef?
    private var handler: EventHandlerRef?
    private var observers = [NSObjectProtocol]()
    private(set) var server: OBSServer?
    private(set) var secure = false
    private(set) var mode = "rhythm"
    private var activePlayer: String?
    private var title = ""
    private var nextCheck = 0.0
    private var quietChecks = 0
    private var observedPlayers = Set<String>()
    private let players = [
        "com.apple.Music.playerInfo": "com.apple.Music",
        "com.spotify.client.PlaybackStateChanged": "com.spotify.client",
        "com.netease.163music": "com.netease.163music",
        "com.netease.163music.playerInfo": "com.netease.163music"
    ]
    init(_ host: AppDelegate) {
        self.host = host
        if let saved = host.defaults.string(forKey:"inputMode"), ["exact","paused"].contains(saved) { mode = saved }
    }
    var paused: Bool { mode == "paused" }
    var blocked: Bool { paused || secure }
    var shortcut: Bool { hotKey != nil }
    var preferences: [String:Any] {
        let d = host.defaults
        return ["inputMode":mode, "secureInput":secure, "musicEnabled":d.bool(forKey:"musicEnabled"),
                "musicTitles":d.object(forKey:"musicTitles") as? Bool ?? true,
                "musicPhones":d.object(forKey:"musicPhones") as? Bool ?? true,
                "focusGoal":d.string(forKey:"focusGoal") ?? "", "agentEnabled":server != nil]
    }

    func start() {
        var event = EventTypeSpec(eventClass: OSType(kEventClassKeyboard),eventKind: UInt32(kEventHotKeyPressed))
        let target = GetApplicationEventTarget()
        let context = Unmanaged.passUnretained(self).toOpaque()
        let status = InstallEventHandler(target, { _,evt,ctx in
            var id = EventHotKeyID()
            guard let ctx, let evt, GetEventParameter(evt, EventParamName(kEventParamDirectObject),
                EventParamType(typeEventHotKeyID),nil,MemoryLayout<EventHotKeyID>.size,nil,&id) == noErr,
                id.signature == 0x494e4b50 else { return OSStatus(eventNotHandledErr) }
            MainActor.assumeIsolated { Unmanaged<CompanionLinks>.fromOpaque(ctx).takeUnretainedValue().togglePause() }
            return noErr
        },1,&event,context,&handler)
        if status == noErr {
            RegisterEventHotKey(UInt32(kVK_ANSI_P), UInt32(controlKey | optionKey),
                                EventHotKeyID(signature:0x494e4b50,id:1),target,0,&hotKey)
        }
        configure(first:true)
    }
    func stop() {
        if let hotKey { UnregisterEventHotKey(hotKey) }
        if let handler { RemoveEventHandler(handler) }
        stopMusic()
        server?.stop()
        server = nil
    }
    func togglePause() {
        let d = host.defaults
        let previous = d.string(forKey:"previousInputMode") == "exact" ? "exact" : "rhythm"
        d.set(paused ? previous : "paused",forKey:"inputMode")
        configure()
        host.pushOptions()
    }
    private func resetInputTargets() {
        host.settings.clearPartnerTyping()
        host.previousPointer = nil
        host.altHeld = false
        for pet in host.cats {
            pet.webView.cancelPress()
            pet.hit = "none"
            pet.lastCursor = CGPoint(x:-1,y:-1)
            pet.updateMouseTarget()
        }
    }
    func configure(first:Bool = false) {
        let d = host.defaults
        let next = d.string(forKey:"inputMode") ?? "rhythm"
        if first || next != mode {
            mode = ["exact","paused"].contains(next) ? next : "rhythm"
            if !paused { d.set(mode,forKey:"previousInputMode") }
            host.input.stop()
            host.js("cat.releaseInputs()")
            resetInputTargets()
            if !paused {
                checkSecure()
                host.installMouseMonitors()
                host.startKeyboardTap()
            } else { secure = false }
            host.updateStatusPaw()
        }
        if d.object(forKey:"musicTitles") as? Bool == false { title = "" }
        if d.bool(forKey:"musicEnabled") {
            if observers.isEmpty { watchMusic() }
        } else if !observers.isEmpty { stopMusic(); sendMusic() }
        if d.bool(forKey:"agentEnabled") {
            if server == nil { startAgent() }
        } else if let old = server {
            server = nil
            old.stop()
            d.removeObject(forKey:"agentToken")
            d.removeObject(forKey:"agentPort")
            host.js("cat.setAgent({state:'idle'})")
        }
    }
    func checkSecure() {
        guard !paused else { return }
        let now = IsSecureEventInputEnabled()
        guard now != secure else { return }
        secure = now
        host.input.clearState()
        resetInputTargets()
        host.js("cat.setSecureInput(\(now))")
    }
    func poll(_ now: Double) {
        checkSecure()
        guard now >= nextCheck, !observers.isEmpty else { return }
        nextCheck = now + 2
        if let player = activePlayer {
            let apps = NSRunningApplication.runningApplications(withBundleIdentifier:player)
            if !apps.isEmpty {
                if #available(macOS 14.2, *), apps.allSatisfy({ Self.outputActive($0) == false }) {
                    quietChecks += 1
                    if quietChecks < 2 { return }
                } else { quietChecks = 0; return }
            }
            activePlayer = nil; title = ""; sendMusic()
        }
        // If enabled mid-song, a player may not post a notification until
        // the next track. An explicit pause always wins over its open stream.
        if #available(macOS 14.2, *) {
            for player in Set(players.values).subtracting(observedPlayers) {
                let apps = NSRunningApplication.runningApplications(withBundleIdentifier:player)
                if apps.contains(where:{ Self.outputActive($0) == true }) {
                    activePlayer = player; quietChecks = 0; sendMusic(); break
                }
            }
        }
    }
    // Read a Boolean for known music applications only. No tap or audio buffers.
    @available(macOS 14.2, *)
    private static func outputActive(_ app:NSRunningApplication) -> Bool? {
        var pid = app.processIdentifier
        var address = AudioObjectPropertyAddress(mSelector:kAudioHardwarePropertyTranslatePIDToProcessObject,
            mScope:kAudioObjectPropertyScopeGlobal,mElement:kAudioObjectPropertyElementMain)
        var process = AudioObjectID(kAudioObjectUnknown)
        var size = UInt32(MemoryLayout<AudioObjectID>.size)
        guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address,
            UInt32(MemoryLayout<pid_t>.size), &pid, &size, &process) == noErr,
            process != kAudioObjectUnknown else { return nil }
        var active: UInt32 = 0
        address.mSelector = kAudioProcessPropertyIsRunningOutput
        guard AudioObjectGetPropertyData(process,&address,0,nil,&size,&active) == noErr else { return nil }
        return active != 0
    }
    private func watchMusic() {
        for (name,player) in players {
            let observer = DistributedNotificationCenter.default().addObserver(forName:NSNotification.Name(name),
                object:nil,queue:.main) { [weak self] notification in
                guard let info = notification.userInfo,
                      let status = (info["Player State"] ?? info["Playback State"] ?? info["state"]) as? String else { return }
                let track = (info["Name"] ?? info["title"]) as? String ?? ""
                MainActor.assumeIsolated {
                    guard let self, !self.observers.isEmpty else { return }
                    self.observedPlayers.insert(player)
                    self.quietChecks = 0
                    if status.lowercased() == "playing" {
                        self.activePlayer = player
                        self.title = self.host.defaults.object(forKey:"musicTitles") as? Bool == false ? "" : String(track.prefix(120))
                    } else if self.activePlayer == player {
                        self.activePlayer = nil; self.title = ""
                    } else { return }
                    self.sendMusic()
                }
            }
            observers.append(observer)
        }
    }
    private func stopMusic() {
        observers.forEach { DistributedNotificationCenter.default().removeObserver($0) }
        observers.removeAll()
        observedPlayers.removeAll()
        activePlayer = nil; title = ""
    }
    func sendMusic(to pet: CatPanel? = nil) {
        let data: [String:Any] = ["playing": activePlayer != nil,"title":title]
        for cat in pet.map({[$0]}) ?? host.cats where cat.pageReady {
            cat.webView.callAsyncJavaScript("cat.setMusic(data)",arguments:["data":data],in:nil,in:.page,completionHandler:nil)
        }
    }
    private func startAgent() {
        let d = host.defaults
        let saved = d.string(forKey:"agentToken")
        let token = saved ?? UUID().uuidString.replacingOccurrences(of:"-",with:"").lowercased()
        do {
            server = try OBSServer(port:UInt16(exactly:d.integer(forKey:"agentPort")) ?? 0,token:token) { [weak self] status in
                DispatchQueue.main.async {
                    guard let self, self.server?.token == token else { return }
                    if status["state"] == "desk", let board = status["note"] {
                        self.host.keyboardColor = board
                        self.host.pushOptions()
                    } else {
                        for pet in self.host.cats where pet.pageReady {
                            pet.webView.callAsyncJavaScript("cat.setAgent(data)",arguments:["data":status],in:nil,in:.page,completionHandler:nil)
                        }
                    }
                }
            }
            d.set(token,forKey:"agentToken")
            d.set(Int(server!.port),forKey:"agentPort")
        } catch { d.set(false,forKey:"agentEnabled") }
    }
}
