import Foundation
import WebKit

// WKWebView gives file pages opaque origins. Resolve only exact bundled
// model URLs, never a filesystem path supplied by the page.
final class ModelResource: NSObject, WKURLSchemeHandler {
    private static let base = "inkpaw-model://bundle/"
    private let files: [URL: URL]

    private init(webDirectory: URL) {
        let art = webDirectory.appendingPathComponent("pet-art")
        let figures = art.appendingPathComponent("figures")
        let models = (try? FileManager.default.contentsOfDirectory(atPath: figures.path)) ?? []
        let allowed = models.filter { $0.range(of: #"^[a-zA-Z0-9]+\.(glb|coat\.png)$"#, options: .regularExpression) != nil }
        let paths = ["inkpaw-full.glb"] + allowed.map { "figures/" + $0 }
        files = Dictionary(uniqueKeysWithValues: paths.map {
            (URL(string: Self.base + $0)!, art.appendingPathComponent($0))
        })
    }

    @MainActor static func configuration(webDirectory: URL? = Bundle.main.resourceURL?.appendingPathComponent("web")) -> WKWebViewConfiguration {
        let config = WKWebViewConfiguration()
        if let webDirectory {
            config.setURLSchemeHandler(ModelResource(webDirectory: webDirectory), forURLScheme: "inkpaw-model")
            config.userContentController.addUserScript(WKUserScript(
                source: "window.inkPawModelBase = '\(base)'",
                injectionTime: .atDocumentStart, forMainFrameOnly: false))
        }
        return config
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard task.request.httpMethod == "GET", let url = task.request.url, let file = files[url] else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        do {
            let data = try Data(contentsOf: file, options: .mappedIfSafe)
            let type = file.pathExtension == "glb" ? "model/gltf-binary" : "image/png"
            let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil,
                headerFields: ["Content-Type": type, "Access-Control-Allow-Origin": "null"])!
            task.didReceive(response)
            task.didReceive(data)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
