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
    private let coding = CodingBridge()
    private(set) var connected = Set<String>()
    private(set) var secure = false
    private(set) var mode = "rhythm"
    private var activePlayer: String?
    private var display = "title"
    private var title = "", artist = "", album = ""
    private var position = 0.0, duration = 0.0, updated = 0.0
    private var lastPlayer: String?
    private var readingPosition = false
    private var verifyPause = false
    private var cache = LyricCache()
    private var lookup: Task<Void,Never>?
    private var nextCheck = 0.0, nextPositionCheck = 0.0
    private var playback = PlaybackMonitor()
    private let netEase = NetEasePlayback()
    private var readingControl = false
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
                "musicDisplay":display,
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
        if let server { coding.close(server,exiting:true) }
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
        display = d.string(forKey:"musicDisplay") ?? "title"
        if !["notes","lyrics"].contains(display) { display = "title" }
        if display != "lyrics" { lookup?.cancel(); lookup = nil }
        if d.bool(forKey:"musicEnabled") {
            if observers.isEmpty { watchMusic() }
        } else if !observers.isEmpty { stopMusic(); sendMusic() }
        if d.bool(forKey:"agentEnabled") {
            if server == nil { startAgent() }
        } else if let old = server {
            server = nil
            old.stop()
            coding.close(old)
            connected.removeAll()
            d.removeObject(forKey:"agentToken")
            d.removeObject(forKey:"agentPort")
            host.js("cat.setAgent({state:'idle',reset:true})")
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
        if let player = activePlayer {
            let apps = NSRunningApplication.runningApplications(withBundleIdentifier:player)
            if apps.isEmpty {
                playback.exited(player)
            } else {
                let output = Self.outputState(apps)
                if player == NetEasePlayback.bundle, AXIsProcessTrusted(), let app = apps.first {
                    nextCheck = now + PlaybackMonitor.activeInterval
                    checkNetEase(app,output:output)
                    return
                }
                if playback.sample(output,for:player,current:true) != .pause {
                    nextCheck = now + PlaybackMonitor.activeInterval
                    if now >= nextPositionCheck { syncPosition(player) }
                    return
                }
            }
            pauseMusic()
        }
        nextCheck = now + PlaybackMonitor.discoveryInterval
        // Recheck once after a pause. A stale notification or transient loss
        // of the app's audio process must not suppress the rest of the track.
        if verifyPause, !readingPosition, let player = lastPlayer {
            verifyPause = false
            if !NSRunningApplication.runningApplications(withBundleIdentifier:player).isEmpty {
                syncPosition(player)
            }
        }
        // If enabled mid-song, a player may not post a notification until
        // the next track. An explicit pause always wins over its open stream.
        if #available(macOS 14.2, *) {
            for player in Set(players.values) {
                let apps = NSRunningApplication.runningApplications(withBundleIdentifier:player)
                if apps.isEmpty { playback.exited(player); continue }
                let output = Self.outputState(apps)
                if player == NetEasePlayback.bundle, output == true, AXIsProcessTrusted(), let app = apps.first {
                    // Even while paused the previous stream can remain open.
                    // Never rediscover it solely because that flag is still on.
                    nextCheck = now + 0.25
                    checkNetEase(app,output:output)
                    continue
                }
                if playback.sample(output,for:player,current:false) == .play {
                    updateTrack(player,"","",""); syncPosition(player); break
                }
            }
        }
    }
    private func checkNetEase(_ app: NSRunningApplication, output: Bool?) {
        let player = NetEasePlayback.bundle
        let sample = updated
        guard !readingControl else { return }
        readingControl = true
        Task { [weak self, netEase] in
            let playing = await netEase.read(app.processIdentifier)
            guard let self else { return }
            self.readingControl = false
            guard !self.observers.isEmpty, self.updated == sample, !app.isTerminated,
                  self.activePlayer == nil || self.activePlayer == player else { return }
            let current = self.activePlayer == player
            let event = self.playback.sample(output,for:player,current:current,controlPlaying:playing)
            if current && event == .pause {
                self.pauseMusic()
            } else if !current && event == .play {
                self.updateTrack(player,"","","")
            }
        }
    }
    private static func outputState(_ apps: [NSRunningApplication]) -> Bool? {
        guard #available(macOS 14.2, *) else { return nil }
        let states = apps.map(outputActive)
        if states.contains(true) { return true }
        return states.contains(nil) ? nil : false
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
            UInt32(MemoryLayout<pid_t>.size), &pid, &size, &process) == noErr else { return nil }
        // A stopped player can release its audio process altogether. Only
        // an earlier confirmed stream can turn this absence into a pause.
        guard process != kAudioObjectUnknown else { return false }
        var active: UInt32 = 0
        address.mSelector = kAudioProcessPropertyIsRunningOutput
        guard AudioObjectGetPropertyData(process,&address,0,nil,&size,&active) == noErr else { return nil }
        return active != 0
    }
    private var song: Song { Song(title:title,artist:artist) }
    private func updateTrack(_ player:String, _ name:String, _ singer:String, _ record:String,
                             seconds:Double = 0, progress:Double? = nil) {
        let now = Date().timeIntervalSince1970
        let changed = lastPlayer != player || title != name || artist != singer || album != record
        if changed {
            lookup?.cancel(); lookup = nil
            title = name; artist = singer; album = record
            lastPlayer = player; duration = 0; position = 0
        } else if activePlayer != nil { position += now - updated }
        if seconds.isFinite && seconds > 0 { duration = seconds }
        if let progress, progress.isFinite && progress >= 0 { position = progress }
        updated = now
        if activePlayer != player { nextCheck = 0 }
        activePlayer = player
        verifyPause = false
        sendMusic()
    }
    private func pauseMusic() {
        let now = Date().timeIntervalSince1970
        position += now - updated
        updated = now
        activePlayer = nil
        verifyPause = display == "lyrics"
        sendMusic()
    }
    // Query only a known running player, in lyrics mode. Automation refusal
    // leaves the notification-based clock running. No track data enters code.
    private func syncPosition(_ player:String) {
        guard display == "lyrics", !readingPosition,
              ["com.apple.Music","com.spotify.client"].contains(player) else { return }
        nextPositionCheck = ProcessInfo.processInfo.systemUptime + 2
        readingPosition = true
        let sample = updated
        DispatchQueue.global(qos:.utility).async { [weak self] in
            let task = Process(), pipe = Pipe()
            task.executableURL = URL(fileURLWithPath:"/usr/bin/osascript")
            task.arguments = ["-l","JavaScript","-e","""
            const app = Application('\(player)');
            if (app.running() && app.playerState() === 'playing') {
                const track = app.currentTrack();
                JSON.stringify([track.name(),track.artist(),track.album(),track.duration(),app.playerPosition()])
            }
            """]
            task.standardOutput = pipe
            task.standardError = FileHandle.nullDevice
            var result: Data?
            if (try? task.run()) != nil {
                result = pipe.fileHandleForReading.readDataToEndOfFile()
                task.waitUntilExit()
            }
            let data = result
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.readingPosition = false
                guard self.lastPlayer == player, self.display == "lyrics", self.updated == sample,
                      let data, let fields = try? JSONSerialization.jsonObject(with:data) as? [Any],
                      fields.count == 5, let title = fields[0] as? String, !title.isEmpty,
                      let pos = fields[4] as? Double else { return }
                let seconds = (fields[3] as? Double ?? 0) / (player == "com.spotify.client" ? 1000 : 1)
                self.playback.confirmedPlaying(player)
                self.updateTrack(player,String(title.prefix(160)),String((fields[1] as? String ?? "").prefix(160)),
                    String((fields[2] as? String ?? "").prefix(160)),seconds:seconds,progress:pos)
            }
        }
    }
    private func watchMusic() {
        nextCheck = 0
        for (name,player) in players {
            let observer = DistributedNotificationCenter.default().addObserver(forName:NSNotification.Name(name),
                object:nil,queue:.main) { [weak self] notification in
                guard let info = notification.userInfo,
                      let status = (info["Player State"] ?? info["Playback State"] ?? info["state"]) as? String else { return }
                MainActor.assumeIsolated {
                    guard let self, !self.observers.isEmpty else { return }
                    guard let event = self.playback.notification(status,from:player) else { return }
                    if event == .play {
                        func field(_ key:String) -> String {
                            String(((info[key] ?? info[key.lowercased()]) as? String ?? "").prefix(160))
                        }
                        let name = field("Name").isEmpty ? field("title") : field("Name")
                        // Some players only send state on resume.
                        let resume = self.lastPlayer == player && name.isEmpty
                        self.updateTrack(player,resume ? self.title : name,resume ? self.artist : field("Artist"),
                            resume ? self.album : field("Album"),
                            seconds:(info["Total Time"] as? Double ?? 0)/1000,progress:info["Player Position"] as? Double)
                        self.syncPosition(player)
                    } else if self.activePlayer == player { self.pauseMusic() }
                }
            }
            observers.append(observer)
        }
    }
    private func stopMusic() {
        observers.forEach { DistributedNotificationCenter.default().removeObserver($0) }
        observers.removeAll()
        playback = PlaybackMonitor()
        lookup?.cancel(); lookup = nil
        activePlayer = nil; lastPlayer = nil; verifyPause = false
        title = ""; artist = ""; album = ""; duration = 0; position = 0; updated = 0
    }
    func sendMusic(to pet: CatPanel? = nil) {
        let key = song
        var lines = [LyricLine]()
        if display == "lyrics", activePlayer != nil, let url = key.requestURL {
            if let cached = cache.lookup(key) { lines = cached }
            else if lookup == nil {
                lookup = Task { [weak self] in
                    let result = await LyricCache.fetch(url)
                    guard let self, !Task.isCancelled, self.display == "lyrics", self.song == key else { return }
                    self.lookup = nil
                    self.cache.store(key,result)
                    self.sendMusic()
                }
            }
        }
        var data: [String:Any] = ["playing": activePlayer != nil,"title":"","lines":[]]
        if display != "notes" && activePlayer != nil {
            data["title"] = title; data["artist"] = artist; data["album"] = album
            data["position"] = position; data["duration"] = duration; data["updatedAt"] = updated*1000
            data["lines"] = lines.map { ["t":$0.t,"text":$0.text] as [String:Any] }
        }
        for cat in pet.map({[$0]}) ?? host.cats where cat.pageReady {
            cat.webView.callAsyncJavaScript("cat.setMusic(data)",arguments:["data":data],in:nil,in:.page,completionHandler:nil)
        }
    }
    func manageTools(_ action:String, clients:[String]) {
        guard let server else { host.settings.receive("inkToolResult",["error":"offline"]); return }
        coding.manage(action,clients:clients) { [weak self,weak server] reply in
            guard let self, let server, server === self.server else {return}
            if action=="unlink" {
                for id in clients {
                    self.connected.remove(id)
                    self.host.js("cat.setAgent({state:'idle',source:'\(id)'})")
                }
            }
            self.host.settings.receive("inkToolResult", reply.merging(["seen":self.connected.sorted()]) {_,new in new})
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
                    if let id=status["source"] {
                        self.connected.insert(id)
                        if self.host.settings.window?.isVisible == true {self.host.settings.receive("inkToolSeen",status)}
                    }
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
            coding.bind(server!)
            d.set(token,forKey:"agentToken")
            d.set(Int(server!.port),forKey:"agentPort")
        } catch {
            // A busy local port is not a change to the user's preference.
            // The UI reports server availability separately.
            host.log("Programming companion listener unavailable")
        }
    }
}
