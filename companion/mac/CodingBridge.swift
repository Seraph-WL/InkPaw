import Foundation

/// Run only the signed helper in this bundle. Only provider IDs cross the
/// settings boundary. Paths, commands, event names and credentials are native.
final class CodingBridge {
    private let queue = DispatchQueue(label:"local.inkpaw.connections", qos:.userInitiated)
    private static func endpoint(_ server: OBSServer) -> [String:Any] {
        ["port":Int(server.port),"token":server.relayToken]
    }

    private static func perform(_ request:[String:Any]) -> [String:Any] {
        let unavailable = ["error":"unavailable"]
        guard !MacInstallLocation.isTemporary, let host = Bundle.main.executableURL else {return unavailable}
        let binary = host.deletingLastPathComponent().appendingPathComponent("inkpaw-connect")
        return invoke(binary:binary,request:request)
    }

    static func invoke(binary:URL,request:[String:Any],environment:[String:String]? = nil) -> [String:Any] {
        let unavailable = ["error":"unavailable"]
        let proc=Process(), input=Pipe(), output=Pipe()
        proc.executableURL=binary
        proc.arguments=["--manage"]
        proc.standardInput=input
        proc.standardOutput=output
        proc.standardError=FileHandle.nullDevice
        if let environment { proc.environment=environment }
        do {
            let data=try JSONSerialization.data(withJSONObject:request)
            guard data.count<=4096 else {return unavailable}
            try proc.run()
            DispatchQueue.global(qos:.utility).asyncAfter(deadline:.now()+8) {
                if proc.isRunning { proc.terminate() }
            }
            try input.fileHandleForWriting.write(contentsOf:data)
            try input.fileHandleForWriting.close()
            let result=try output.fileHandleForReading.readToEnd() ?? Data()
            proc.waitUntilExit()
            guard proc.terminationStatus==0, result.count<=65536,
                  let value=try JSONSerialization.jsonObject(with:result) as? [String:Any] else {return unavailable}
            return value
        } catch {
            if proc.isRunning { proc.terminate() }
            return unavailable
        }
    }

    func bind(_ server:OBSServer) {
        let endpoint=Self.endpoint(server)
        queue.async { _ = Self.perform(["action":"enable","endpoint":endpoint]) }
    }

    func close(_ server:OBSServer, exiting:Bool=false) {
        let endpoint=Self.endpoint(server)
        let revoke: @Sendable () -> Void = { _ = Self.perform(["action":"pause","endpoint":endpoint]) }
        if exiting { queue.sync(execute:revoke) } else { queue.async(execute:revoke) }
    }

    func manage(_ action:String, clients:[String], completion:@escaping @MainActor ([String:Any])->Void) {
        guard ["inspect","link","unlink"].contains(action), clients.count<=32,
              clients.allSatisfy({ id in (1...16).contains(id.utf8.count) && id.utf8.allSatisfy({(97...122).contains($0)}) })
        else { return }
        queue.async {
            let result=Self.perform(["action":action,"clients":clients])
            DispatchQueue.main.async { completion(result) }
        }
    }
}
