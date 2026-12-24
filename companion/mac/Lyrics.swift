import Foundation

struct Song: Hashable {
    let title, artist: String
    var requestURL: URL? {
        guard !title.isEmpty, !artist.isEmpty else { return nil }
        var url = URLComponents(string:"https://lrclib.net/api/get")!
        url.queryItems = [URLQueryItem(name:"track_name",value:title), URLQueryItem(name:"artist_name",value:artist)]
        url.percentEncodedQuery = url.percentEncodedQuery?.replacingOccurrences(of:"+",with:"%2B")
        return url.url
    }
}

struct LyricLine: Equatable {
    let t: Double
    let text: String

    static func parse(_ lrc: String) -> [Self] {
        var lines = [Self]()
        for row in lrc.split(whereSeparator: { $0.isNewline }) {
            var rest = row[...], times = [Double]()
            while rest.first == "[", let end = rest.firstIndex(of:"]") {
                let fields = rest[rest.index(after:rest.startIndex)..<end].split(separator:":",omittingEmptySubsequences:false)
                guard fields.count == 2, let m = Int(fields[0]), (0...999).contains(m),
                      let s = Double(fields[1]), (0..<60).contains(s) else { break }
                times.append(Double(m)*60+s)
                rest = rest[rest.index(after:end)...]
                if times.count >= 32 { break }
            }
            let text = String(rest.trimmingCharacters(in:.whitespacesAndNewlines).prefix(300))
            for t in times where lines.count < 1000 { lines.append(Self(t:t,text:text)) }
            if lines.count == 1000 { break }
        }
        return lines.contains(where:{ !$0.text.isEmpty }) ? lines.sorted { $0.t < $1.t } : []
    }
}

// Both hits and misses stay in memory only. Never forward the query on a redirect.
struct LyricCache {
    private var entries = [(Song,[LyricLine])]()
    mutating func lookup(_ song: Song) -> [LyricLine]? {
        guard let i = entries.firstIndex(where:{ $0.0 == song }) else { return nil }
        let hit = entries.remove(at:i)
        entries.append(hit)
        return hit.1
    }
    mutating func store(_ song: Song, _ lines: [LyricLine]) {
        entries.removeAll { $0.0 == song }
        entries.append((song,lines))
        if entries.count > 80 { entries.removeFirst() }
    }
    private final class NoRedirect: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }
    private struct Result: Decodable { let instrumental: Bool?; let syncedLyrics: String? }
    static func fetch(_ url: URL) async -> [LyricLine] {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = 3
        config.timeoutIntervalForResource = 2.9
        let session = URLSession(configuration:config,delegate:NoRedirect(),delegateQueue:nil)
        defer { session.invalidateAndCancel() }
        var request = URLRequest(url:url)
        request.setValue("InkPaw",forHTTPHeaderField:"User-Agent")
        guard !Task.isCancelled, let (data,response) = try? await session.data(for:request),
              (response as? HTTPURLResponse)?.statusCode == 200, data.count <= 1_048_576,
              let result = try? JSONDecoder().decode(Result.self,from:data),
              result.instrumental != true, let lrc = result.syncedLyrics else { return [] }
        return LyricLine.parse(lrc)
    }
}
