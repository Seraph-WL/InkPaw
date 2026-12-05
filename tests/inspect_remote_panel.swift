// Read-only diagnostic. Run: xcrun swift tests/inspect_remote_panel.swift <PID or .app path> [window ID]
import Cocoa
import ScreenCaptureKit

struct CheckError: Error, CustomStringConvertible {
    let description: String
    init(_ message: String) { description = message }
}

@available(macOS 14, *)
func countPixels(_ filter: SCContentFilter, width: Int, height: Int) async throws -> String {
    let config = SCStreamConfiguration()
    config.width = width
    config.height = height
    config.showsCursor = false
    config.ignoreShadowsSingleWindow = true
    let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
    var pixels = [UInt8](repeating: 0, count: width * height * 4)
    return pixels.withUnsafeMutableBytes { bytes in
        let context = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8,
                                bytesPerRow: width*4, space: CGColorSpaceCreateDeviceRGB(),
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        var opaque = 0, bright = 0
        for i in stride(from: 0, to: bytes.count, by: 4) {
            if bytes[i+3] > 220 { opaque += 1 }
            if bytes[i+3] > 128 && max(bytes[i], bytes[i+1], bytes[i+2]) > 75 { bright += 1 }
        }
        return "\(width)x\(height) sample, opaque=\(opaque) brightPet=\(bright)"
    }
}

@MainActor func inspect() async throws {
    let arguments = Array(CommandLine.arguments.dropFirst())
    guard (1...2).contains(arguments.count) else { throw CheckError("Supply the running InkPaw PID or full .app path, then an optional window ID.") }
    let app: NSRunningApplication?
    if let pid = Int32(arguments[0]) {
        app = NSRunningApplication(processIdentifier: pid)
    } else {
        let target = URL(fileURLWithPath: arguments[0]).resolvingSymlinksInPath().standardizedFileURL
        let matches = NSWorkspace.shared.runningApplications.filter { $0.bundleURL?.resolvingSymlinksInPath().standardizedFileURL.path == target.path }
        guard matches.count == 1 else { throw CheckError("Expected one running application at this path; found \(matches.count). Supply its actual PID.") }
        app = matches[0]
    }
    guard let app, app.executableURL?.lastPathComponent == "InkPaw", let bundle = app.bundleIdentifier else {
        throw CheckError("The supplied process is not a running InkPaw application.")
    }
    let targetID = arguments.count == 2 ? UInt32(arguments[1]) : nil
    if arguments.count == 2 && targetID == nil { throw CheckError("Invalid numeric window ID") }
    let capture = CGPreflightScreenCaptureAccess()
    print("process=\(app.processIdentifier) bundle=\(bundle) appHidden=\(app.isHidden) captureAccess=\(capture)")
    let list = CGWindowListCopyWindowInfo([.optionAll, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    let displays = NSScreen.screens.compactMap { ($0.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value }
    var candidates = [(CGWindowID, CGRect)]()
    for item in list where item[kCGWindowOwnerPID as String] as? Int32 == app.processIdentifier {
        guard let id = item[kCGWindowNumber as String] as? UInt32, targetID == nil || targetID == id,
              let dict = item[kCGWindowBounds as String] as? NSDictionary,
              let frame = CGRect(dictionaryRepresentation: dict as CFDictionary), frame.width >= 100,
              abs(frame.width * 368 / 360 - frame.height) <= 3 else { continue }
        candidates.append((id, frame))
        print("catWindow=\(id) quartzFrame=\(frame) onScreen=\(item[kCGWindowIsOnscreen as String] as? Bool ?? false) alpha=\(item[kCGWindowAlpha as String] ?? "?") layer=\(item[kCGWindowLayer as String] ?? "?") sharing=\(item[kCGWindowSharingState as String] ?? "?")")
        for display in displays {
            let screen = CGDisplayBounds(display), overlap = screen.intersection(frame)
            print("  display=\(display) bounds=\(screen) overlap=\(overlap.isNull ? CGSize.zero : overlap.size)")
        }
    }
    guard !candidates.isEmpty else { throw CheckError("No cat-sized window matches this process and optional window ID.") }
    guard #available(macOS 14, *), capture else {
        print("Capture unavailable. Geometry was inspected without requesting permission.")
        return
    }
    let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
    for (id, frame) in candidates {
        guard let w = content.windows.first(where: { $0.windowID == id && $0.owningApplication?.processID == app.processIdentifier }) else {
            print("catWindow=\(id) absent from shareable onscreen windows")
            continue
        }
        let individual = SCContentFilter(desktopIndependentWindow: w)
        print("catWindow=\(id) independent", try await countPixels(individual, width: 192, height: 192))
        for display in content.displays {
            guard displays.contains(display.displayID), !frame.intersection(CGDisplayBounds(display.displayID)).isEmpty else { continue }
            let filtered = SCContentFilter(display: display, including: [w])
            filtered.includeMenuBar = false
            let bounds = CGDisplayBounds(display.displayID)
            let width = min(1024, Int(bounds.width)), height = max(1, Int((CGFloat(width) * bounds.height / bounds.width).rounded()))
            print("catWindow=\(id) display=\(display.displayID) only this window", try await countPixels(filtered, width: width, height: height))
        }
    }
}

do { try await inspect() } catch { fputs("ERROR \(error)\n", stderr); exit(1) }
