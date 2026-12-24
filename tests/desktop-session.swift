import Foundation

@main
enum DesktopSessionCheck {
    static func main() throws {
        let args = CommandLine.arguments
        if args.count == 2 {
            let gate = DesktopSession()
            let owned = try gate.acquire(URL(fileURLWithPath: args[1]))
            exit(owned ? 0 : 2)
        }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at:file) }
        func secondProcess() throws -> Int32 {
            let process = Process()
            process.executableURL = URL(fileURLWithPath: args[0])
            process.arguments = [file.path]
            try process.run()
            process.waitUntilExit()
            return process.terminationStatus
        }
        do {
            let first = DesktopSession()
            guard try first.acquire(file) else { fatalError("No initial owner") }
            let blocked = try withExtendedLifetime(first) { try secondProcess() }
            precondition(blocked == 2, "Two processes acquired the desktop")
        }
        let handoff = try secondProcess()
        precondition(handoff == 0, "Relaunch was blocked after the first owner quit")
        print("PASS duplicate desktop blocked and clean relaunch acquired the same session")
    }
}
