import Foundation

// Two Launch Services identities can briefly point at the same installed app
// after Sparkle replaces the bundle. Serialize desktop startup per user, before
// WebKit, the journal, login items or local listeners can touch shared state.
final class DesktopSession {
    private var descriptor: Int32 = -1
    deinit { if descriptor >= 0 { close(descriptor) } }

    // Keep the file in place. The kernel releases the lock at exit, including
    // crashes. Removing a locked file would let another opener bypass the lock.
    func acquire(_ url: URL) throws -> Bool {
        if descriptor >= 0 { return true }
        descriptor = open(url.path, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK | O_EXLOCK, 0o600)
        if descriptor >= 0 { return true }
        let code = errno
        if code == EWOULDBLOCK { return false }
        throw NSError(domain:NSPOSIXErrorDomain, code:Int(code))
    }
}
