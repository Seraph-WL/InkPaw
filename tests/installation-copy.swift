// Exercises the same code as the floating installer with a signed test bundle.
// No Launch Services calls or writes outside a fresh temporary directory.
import Foundation

@main
struct InstallationCheck {
    static func main() throws {
        let source=URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true)
        let fm=FileManager.default
        let root=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString,isDirectory:true)
        try fm.createDirectory(at:root,withIntermediateDirectories:false)
        defer {try? fm.removeItem(at:root)}
        let dest=root.appendingPathComponent("InkPaw.app",isDirectory:true)
        func copy(_ replace: Bool) throws -> AppInstallation {
            try AppInstallation.install(from:source,to:dest,replace:replace)
        }
        let id=Bundle(url:source)!.bundleIdentifier!
        let localized=root.appendingPathComponent("墨爪键盘猫.app",isDirectory:true)
        func target() throws -> URL { try AppInstallation.destination(in:root,identifier:id) }
        let initial = try target()
        precondition(initial==dest)
        try fm.copyItem(at:source,to:localized)
        let fromDMG = try target()
        precondition(fromDMG==localized)
        try fm.copyItem(at:source,to:dest)
        precondition((try? target()) == nil)
        try fm.removeItem(at:localized)
        let existing = try target()
        precondition(existing==dest)
        try fm.removeItem(at:dest)
        try fm.createDirectory(at:dest,withIntermediateDirectories:false)
        let notInkPaw = try target()
        precondition(notInkPaw == localized)
        precondition((try? copy(true)) == nil)
        try fm.removeItem(at:dest)
        print("PASS fresh install, Finder copy, previous one-click install and ambiguous copies")
        let first=try copy(false)
        precondition(fm.contentsEqual(atPath:source.path,andPath:dest.path))
        first.finish(launched:false)
        precondition(!fm.fileExists(atPath:dest.path))
        try copy(false).finish(launched:true)
        let marker=dest.appendingPathComponent("old-copy")
        try Data("previous".utf8).write(to:marker)
        precondition((try? copy(false)) == nil)
        let pending=try copy(true)
        precondition(!fm.fileExists(atPath:marker.path))
        pending.finish(launched:false)
        precondition(fm.fileExists(atPath:marker.path))
        try copy(true).finish(launched:true)
        precondition(fm.contentsEqual(atPath:source.path,andPath:dest.path))
        let corrupt=root.appendingPathComponent("Corrupt.app")
        try fm.copyItem(at:source,to:corrupt)
        try Data("modified".utf8).write(to:corrupt.appendingPathComponent("Contents/Resources/web/settings.html"))
        precondition((try? AppInstallation.install(from:corrupt,to:dest,replace:true)) == nil)
        precondition(fm.contentsEqual(atPath:source.path,andPath:dest.path))
        print("PASS verified app copy, overwrite guard, rollback, replacement and damaged source")
    }
}
