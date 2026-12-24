// Verify with the same public key that the desktop will use. The signing
// helper's own check cannot tell whether the operator selected a different key.
import Foundation
import CryptoKit

let args = CommandLine.arguments
guard args.count == 4,
      let publicBytes = Data(base64Encoded: args[1]),
      let signature = Data(base64Encoded: args[2]) else { exit(2) }
let payload = try Data(contentsOf: URL(fileURLWithPath: args[3]), options: .mappedIfSafe)
let key = try Curve25519.Signing.PublicKey(rawRepresentation: publicBytes)
guard key.isValidSignature(signature, for: payload) else {
    FileHandle.standardError.write(Data("Sparkle signature does not match SUPublicEDKey\n".utf8))
    exit(1)
}
