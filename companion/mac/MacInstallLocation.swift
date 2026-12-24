import Foundation

// Login items, permissions and integrations must refer to an installation
// that survives unmounting a disk image or cleaning the temporary directory.
enum MacInstallLocation {
    static let isTemporary = isTemporary(Bundle.main.bundleURL)

    static func isTemporary(_ url: URL) -> Bool {
        guard url.isFileURL, url.pathExtension.lowercased() == "app" else { return true }
        let location = url.standardizedFileURL.resolvingSymlinksInPath()
        let keys: Set<URLResourceKey> = [.volumeIsReadOnlyKey, .volumeIsLocalKey, .volumeIsRemovableKey]
        let volume = try? location.resourceValues(forKeys: keys)
        return transient(path: location.path, readOnly: volume?.volumeIsReadOnly,
                         local: volume?.volumeIsLocal, removable: volume?.volumeIsRemovable)
    }

    static func transient(path: String, readOnly: Bool?, local: Bool?, removable: Bool?) -> Bool {
        if readOnly == true || local == false || removable == true { return true }
        let lower = path.lowercased()
        if lower.hasPrefix("/volumes/") && readOnly == nil { return true }
        let parts = lower.split(separator: "/")
        if parts.contains("apptranslocation") || parts.contains(".trash") || parts.contains(".trashes") {
            return true
        }
        let temporary = FileManager.default.temporaryDirectory.resolvingSymlinksInPath().path.lowercased()
        return ["/tmp", "/private/tmp", "/var/tmp", "/private/var/tmp", "/var/folders",
                "/private/var/folders", temporary].contains { lower.hasPrefix($0 + "/") }
    }
}

// Stage on the destination volume so even a read-only DMG can be installed.
// Keep the previous bundle until Launch Services confirms the new instance.
struct AppInstallation {
    static let destination = URL(fileURLWithPath:"/Applications/InkPaw.app",isDirectory:true)
    // Bundle(url:) caches metadata by path even when Finder has replaced
    // the directory. Always read the bundle currently on disk.
    private static func identifier(at url: URL) -> String? {
        guard let data = try? Data(contentsOf:url.appendingPathComponent("Contents/Info.plist")),
              let info = try? PropertyListSerialization.propertyList(from:data, format:nil) as? [String:Any]
        else { return nil }
        return info["CFBundleIdentifier"] as? String
    }

    // A Finder drag preserves the localized DMG name. Reuse that installation
    // rather than silently creating a second copy under a different filename.
    static func destination(in folder: URL, identifier: String) throws -> URL {
        let candidates = ["InkPaw.app", "墨爪键盘猫.app"].map {
            folder.appendingPathComponent($0, isDirectory:true)
        }
        let installed = candidates.filter {
            files.fileExists(atPath:$0.path) && Self.identifier(at:$0) == identifier
        }
        guard installed.count <= 1 else { throw CocoaError(.fileWriteFileExists) }
        if let installed = installed.first { return installed }
        guard let empty = candidates.first(where: { !files.fileExists(atPath:$0.path) }) else {
            throw CocoaError(.fileWriteFileExists)
        }
        return empty
    }

    let target: URL
    let staged: URL
    let replaced: Bool
    private static let files = FileManager.default

    static func install(from source: URL, to target: URL = destination, replace: Bool) throws -> Self {
        let root = target.deletingLastPathComponent()
        let staged = root.appendingPathComponent(".InkPaw-\(UUID().uuidString).app",isDirectory:true)
        guard source.standardizedFileURL != target.standardizedFileURL,
              let identifier = Self.identifier(at:source) else { throw CocoaError(.fileReadCorruptFile) }
        func verifyDestination() throws {
            guard replace else { return }
            guard (try target.resourceValues(forKeys:[.isSymbolicLinkKey])).isSymbolicLink == false,
                  Self.identifier(at:target) == identifier else { throw CocoaError(.fileWriteFileExists) }
        }
        try verifyDestination()
        do {
            try files.copyItem(at:source,to:staged)
            guard let executable = Bundle(url:staged)?.executableURL,
                  files.isExecutableFile(atPath:executable.path),
                  files.contentsEqual(atPath:source.path,andPath:staged.path) else { throw CocoaError(.fileReadCorruptFile) }
            let verify = Process()
            verify.executableURL = URL(fileURLWithPath:"/usr/bin/codesign")
            verify.arguments = ["--verify","--deep","--strict",staged.path]
            try verify.run()
            verify.waitUntilExit()
            guard verify.terminationStatus == 0 else { throw CocoaError(.fileReadCorruptFile) }
            let transaction = Self(target:target,staged:staged,replaced:replace)
            try verifyDestination()
            try transaction.commit()
            return transaction
        } catch {
            try? files.removeItem(at:staged)
            throw error
        }
    }

    private func commit() throws {
        guard renamex_np(staged.path,target.path,UInt32(replaced ? RENAME_SWAP : RENAME_EXCL)) == 0
        else { throw POSIXError(POSIXErrorCode(rawValue:errno) ?? .EIO) }
    }

    func finish(launched: Bool) {
        if !launched {
            if replaced {
                guard (try? commit()) != nil else { return } // retain backup on rollback failure
            } else {
                try? Self.files.removeItem(at:target)
            }
        }
        if replaced { try? Self.files.removeItem(at:staged) }
    }
}
