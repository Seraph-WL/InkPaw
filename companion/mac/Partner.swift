import Foundation

private final class PartnerSession: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
}

enum PartnerChat {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    static func reply(to input: [String: Any]) async throws -> String {
        guard let address = input["endpoint"] as? String, address.utf8.count <= 2048,
              let url = URL(string: address), let host = url.host?.lowercased(), !host.isEmpty,
              url.user == nil, url.password == nil, url.fragment == nil,
              url.scheme == "https" || (url.scheme == "http" && ["127.0.0.1", "localhost", "[::1]", "::1"].contains(host)),
              let model = input["model"] as? String, !model.isEmpty, model.utf8.count <= 256,
              let key = input["key"] as? String, key.utf8.count <= 4096, key.utf8.allSatisfy({ $0 >= 33 && $0 <= 126 }),
              let rows = input["messages"] as? [[String: String]], (1...15).contains(rows.count),
              rows.last?["role"] == "user" else { throw Failure(message: "invalid") }
        var messages: [[String: String]] = []
        var count = 0
        for (i, row) in rows.enumerated() {
            let role = i.isMultiple(of: 2) ? "user" : "assistant"
            guard row["role"] == role, let content = row["content"], !content.isEmpty, content.utf8.count <= 32768 else {
                throw Failure(message: "invalid")
            }
            count += content.utf8.count
            messages.append(["role": role, "content": content])
        }
        guard count <= 120_000 else { throw Failure(message: "invalid") }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !key.isEmpty { request.setValue("Bearer " + key, forHTTPHeaderField: "Authorization") }
        request.httpBody = try JSONSerialization.data(withJSONObject: ["model": model, "messages": messages, "stream": false])
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.urlCache = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForRequest = 45
        config.timeoutIntervalForResource = 55
        let session = URLSession(configuration: config, delegate: PartnerSession(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (stream, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw Failure(message: "network") }
        guard (200...299).contains(http.statusCode) else { throw Failure(message: "HTTP \(http.statusCode)") }
        var data = Data()
        for try await byte in stream {
            guard data.count < 1_048_576 else { throw Failure(message: "oversize") }
            data.append(byte)
        }
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let choice = (object["choices"] as? [[String: Any]])?.first,
              let message = choice["message"] as? [String: Any], let text = message["content"] as? String,
              !text.isEmpty, text.utf8.count <= 32768 else { throw Failure(message: "response") }
        return text
    }
}
