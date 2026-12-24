// Drive the real native request path, signed bundled helper and Swift listener.
// All user-level files live in a fresh temporary home. No real client is invoked.
import Foundation

@main
struct CodingBridgeTest {
    struct Failure: Error, CustomStringConvertible {
        let description: String
        init(_ message:String) {description=message}
    }
    static func expect(_ condition:Bool,_ message:String) throws {
        if !condition { throw Failure(message) }
    }
    static func main() {
        do { try exercise() }
        catch { print("FAILED",error);exit(1) }
    }
    static func exercise() throws {
        let manager=FileManager.default
        let helper=URL(fileURLWithPath:CommandLine.arguments[1]).standardizedFileURL
        let home=manager.temporaryDirectory.resolvingSymlinksInPath().appendingPathComponent(UUID().uuidString)
        try manager.createDirectory(at:home,withIntermediateDirectories:true)
        defer {try? manager.removeItem(at:home)}
        // Foundation shortens /private/var to /var, an actual system symlink.
        // Exercise a regular canonical home like /Users/... on a customer device.
        guard let raw=realpath(home.path,nil) else {throw Failure("missing temporary home")}
        let canonical=String(cString:raw)
        free(raw)
        let env=["HOME":canonical,"PATH":canonical]
        let signal=DispatchSemaphore(value:0)
        let lock=NSLock()
        var events=[[String:String]]()
        let server=try OBSServer { packet in
            lock.lock();events.append(packet);lock.unlock()
            signal.signal()
        }
        defer {server.stop()}
        let endpoint:[String:Any]=["port":Int(server.port),"token":server.relayToken]
        func manage(_ action:String, clients:[String]=[]) -> [String:Any] {
            var request:[String:Any]=["action":action,"clients":clients]
            if ["enable","pause"].contains(action){request["endpoint"]=endpoint}
            return CodingBridge.invoke(binary:helper,request:request,environment:env)
        }
        func emit(_ tool:String,_ event:String,_ session:String) throws {
            let proc=Process(), input=Pipe(),output=Pipe()
            proc.executableURL=helper; proc.arguments=["--inkpaw-event",tool,event]
            proc.environment=env; proc.currentDirectoryURL=home
            proc.standardInput=input;proc.standardOutput=output
            try proc.run()
            let payload=["session_id":session,"prompt":"discard","cwd":"private","tool_input":"discard"]
            try input.fileHandleForWriting.write(contentsOf:JSONSerialization.data(withJSONObject:payload))
            try input.fileHandleForWriting.close()
            proc.waitUntilExit()
            try expect(proc.terminationStatus==0,"nonzero exit")
            try expect(output.fileHandleForReading.readDataToEndOfFile().isEmpty,"unexpected hook output")
        }
        let activation=manage("enable")
        try expect(activation["ready"] as? Bool==true,"receiver did not start, \(activation["error"] ?? "unknown")")
        let ids=["codex","claude"]
        for id in ids {
            try manager.createDirectory(at:home.appendingPathComponent("."+id),withIntermediateDirectories:true)
        }
        let live=home.appendingPathComponent("Library/Application Support/InkPaw/Connections/live.json")
        try expect(manager.fileExists(atPath:live.path),"missing endpoint")
        let list=manage("inspect")["profiles"] as? [[String:Any]]
        try expect(list?.count==19,"incomplete catalog")
        let linked=manage("link",clients:ids)["profiles"] as? [[String:Any]]
        try expect(linked?.filter{($0["enabled"] as? Bool)==true}.count==2,"unexpected clients")
        try emit("codex","UserPromptSubmit","Private session")
        try emit("claude","PermissionRequest","Private session")
        try emit("codex","Stop","Private session")
        for _ in 0..<3 {try expect(signal.wait(timeout:.now()+2) == .success,"no event delivered")}
        lock.lock();let received=events;lock.unlock()
        try expect(received.map{$0["state"]}==["thinking","waiting","done"],"state mismatch")
        try expect(received.allSatisfy{Set($0.keys)==Set(["state","session","source"]) && $0["session"]?.count==24},"wrong payload")
        try expect(received[0]["session"]==received[2]["session"] && received[0]["session"] != received[1]["session"],"grouping mismatch")
        _=manage("unlink",clients:["claude"])
        try emit("claude","Stop","Private session")
        try expect(manage("pause")["ready"] as? Bool==false,"pause failed")
        try emit("codex","PreToolUse","Private session")
        try expect(signal.wait(timeout:.now()+0.25) == .timedOut,"revoked integration still emitting")
        try expect(!manager.fileExists(atPath:live.path),"endpoint survived close")
        print("PASS Swift manager → signed helper → authenticated loopback, session isolation, disconnect and pause")
    }
}
