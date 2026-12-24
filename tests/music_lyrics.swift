import Foundation

@main
struct MusicTests {
    static func main() {
        let lines = LyricLine.parse("[ar:A]\r\n[00:12.50][00:01.125] 月\n[1:00]灯\n[00:62]X")
        precondition(lines == [LyricLine(t:1.125,text:"月"),LyricLine(t:12.5,text:"月"),LyricLine(t:60,text:"灯")])
        precondition(LyricLine.parse("[00:01.00]\nplain lyrics\n[0:NaN]X").isEmpty)
        let song = Song(title:"A+B & 你",artist:"C")
        precondition(song.requestURL!.absoluteString == "https://lrclib.net/api/get?track_name=A%2BB%20%26%20%E4%BD%A0&artist_name=C")
        precondition(Song(title:"A",artist:"").requestURL == nil)
        var cache = LyricCache()
        cache.store(song,lines)
        for i in 1...79 { cache.store(Song(title:String(i),artist:"A"),[]) }
        precondition(cache.lookup(song) == lines)
        cache.store(Song(title:"80",artist:"A"),[])
        precondition(cache.lookup(Song(title:"1",artist:"A")) == nil)
        precondition(cache.lookup(Song(title:"2",artist:"A")) == [])
        precondition(cache.lookup(song) == lines)
        print("PASS Swift LRC, URL fields, local LRU and misses")
    }
}
