import Foundation
import WebKit

// WKWebView gives file pages opaque origins. Expose one bundled binary to the
// scene and its settings preview without broadening the view's file access.
final class ModelResource: NSObject, WKURLSchemeHandler {
    private static let modelURL = URL(string: "inkpaw-model://bundle/inkpaw-full.glb")!
    private let file: URL

    private init(webDirectory: URL) {
        file = webDirectory.appendingPathComponent("pet-art/inkpaw-full.glb")
    }

    @MainActor static func configuration(webDirectory: URL? = Bundle.main.resourceURL?.appendingPathComponent("web")) -> WKWebViewConfiguration {
        let config = WKWebViewConfiguration()
        if let webDirectory {
            config.setURLSchemeHandler(ModelResource(webDirectory: webDirectory), forURLScheme: "inkpaw-model")
            config.userContentController.addUserScript(WKUserScript(
                source: "window.inkPawModelURL = '\(modelURL.absoluteString)'",
                injectionTime: .atDocumentStart, forMainFrameOnly: false))
        }
        return config
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard task.request.url == Self.modelURL, task.request.httpMethod == "GET" else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        do {
            let data = try Data(contentsOf: file, options: .mappedIfSafe)
            let response = HTTPURLResponse(url: Self.modelURL, statusCode: 200, httpVersion: nil,
                headerFields: ["Content-Type": "model/gltf-binary", "Access-Control-Allow-Origin": "null"])!
            task.didReceive(response)
            task.didReceive(data)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
