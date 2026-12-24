// Zeigt Skeet und stellt der Seite window.SkeetApp bereit, wie MainActivity und TrackService auf Android.
import CoreLocation
import UIKit
import UserNotifications
import WebKit

/// Nimmt GPS auf, auch bei gesperrtem iPhone. Jeder Punkt steht sofort in einer Datei und übersteht so einen Absturz.
final class Tracker: NSObject, CLLocationManagerDelegate {
    private let gps = CLLocationManager()
    private let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("live.jsonl")
    private var out: FileHandle?
    private var wanted = false
    private var writeFailed = false
    private(set) var running = false
    var onFix: () -> Void = {}

    override init() { super.init(); gps.delegate = self }

    /// Leer = alles in Ordnung, sonst "erlaubnis", "gps" oder "voll".
    var problem: String {
        if writeFailed { return "voll" }
        switch gps.authorizationStatus {
        case .denied: return CLLocationManager.locationServicesEnabled() ? "erlaubnis" : "gps"
        case .restricted: return "erlaubnis"
        case .notDetermined: return ""
        default: return gps.accuracyAuthorization == .reducedAccuracy ? "erlaubnis" : ""
        }
    }

    func start(fresh: Bool) {
        if running { return }
        if fresh { try? FileManager.default.removeItem(at: file) }
        wanted = true
        if gps.authorizationStatus == .notDetermined { gps.requestWhenInUseAuthorization() } else { begin() }
    }
    private func begin() {
        guard wanted, !running, [.authorizedWhenInUse, .authorizedAlways].contains(gps.authorizationStatus) else { return }
        if !FileManager.default.fileExists(atPath: file.path) { FileManager.default.createFile(atPath: file.path, contents: nil) }
        do { out = try FileHandle(forWritingTo: file); try out?.seekToEnd() } catch { writeFailed = true; return }
        writeFailed = false
        gps.desiredAccuracy = kCLLocationAccuracyBest
        gps.activityType = .otherNavigation
        gps.pausesLocationUpdatesAutomatically = false // sonst endet die Aufnahme in der Hütte
        gps.allowsBackgroundLocationUpdates = true
        gps.showsBackgroundLocationIndicator = true
        gps.startUpdatingLocation()
        running = true
        #if !TEST // im Test verdeckt die Frage die Bilder
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
        #endif
    }
    func stop() {
        wanted = false; running = false
        gps.stopUpdatingLocation(); gps.allowsBackgroundLocationUpdates = false
        try? out?.close(); out = nil
    }

    /// Punkte ab einer Stelle der Datei als {"to":n,"p":[...]}. Nur ganze Zeilen, höchstens 200 KB je Aufruf.
    func read(from: UInt64) -> String {
        guard let f = try? FileHandle(forReadingFrom: file) else { return "{\"to\":0,\"p\":[]}" }
        defer { try? f.close() }
        guard let size = try? f.seekToEnd(), from < size, (try? f.seek(toOffset: from)) != nil,
              let data = try? f.read(upToCount: 200_000), let end = data.lastIndex(of: 10) else { return "{\"to\":\(from),\"p\":[]}" }
        let lines = String(decoding: data[..<end], as: UTF8.self).replacingOccurrences(of: "\n", with: ",")
        return "{\"to\":\(from + UInt64(end) + 1),\"p\":[\(lines)]}"
    }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) { begin() }
    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) { }
    func locationManager(_ m: CLLocationManager, didUpdateLocations all: [CLLocation]) {
        guard let out else { return }
        for l in all where l.horizontalAccuracy >= 0 {
            let alt = l.verticalAccuracy > 0 ? String(format: "%.1f", l.altitude) : "null", v = l.speed >= 0 ? String(format: "%.2f", l.speed) : "null"
            let line = String(format: "[%.0f,%.6f,%.6f,", l.timestamp.timeIntervalSince1970 * 1000, l.coordinate.longitude, l.coordinate.latitude) + "\(alt),\(v),\(Int(l.horizontalAccuracy.rounded()))]\n"
            do { try out.write(contentsOf: Data(line.utf8)); writeFailed = false } catch { writeFailed = true }
        }
        onFix()
    }
}

final class Page: UIViewController, WKNavigationDelegate, WKUIDelegate, UNUserNotificationCenterDelegate {
    private let home = URL(string: ProcessInfo.processInfo.environment["SKEET_HOME"] ?? "https://speedpeed.github.io/skeet/")!
    private let tracker = Tracker()
    private var web: WKWebView!
    private var ticked = Date.distantPast

    // Die Seite erwartet sofort eine Antwort, wie auf Android. In WebKit kann das nur prompt().
    private let bridge = """
    window.SkeetApp = Object.fromEntries(['start', 'stop', 'running', 'problem', 'read', 'alarm', 'shareText', 'shareFile'].map(k => [k, (...a) => JSON.parse(prompt('skeet', JSON.stringify([k, ...a])))]));
    """

    override func loadView() {
        let c = WKWebViewConfiguration()
        c.limitsNavigationsToAppBoundDomains = home.scheme == "https" // nur so läuft der Offline-Speicher (Service Worker)
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.userContentController.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self; web.uiDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = true
        view = web
    }
    override func viewDidLoad() {
        super.viewDidLoad()
        UNUserNotificationCenter.current().delegate = self
        tracker.onFix = { [weak self] in self?.tick() }
        web.load(URLRequest(url: home))
        #if TEST
        remote()
        #endif
    }

    /// Im Hintergrund hält iOS die Seite an. Alle 5 s läuft sie kurz für Gruppe und Warnungen, dazwischen spart sie Strom.
    private func tick() {
        guard UIApplication.shared.applicationState == .background, Date().timeIntervalSince(ticked) >= 5 else { return }
        ticked = Date()
        web.callAsyncJavaScript("dispatchEvent(new Event('skeettick')); await new Promise(r => setTimeout(r, 2000));", in: nil, in: .page)
    }

    private func call(_ a: [Any]) -> Any {
        let text = a.count > 1 ? a[1] as? String ?? "" : ""
        switch a.first as? String {
        case "start": tracker.start(fresh: a.count > 1 && a[1] as? Bool == true)
        case "stop": tracker.stop()
        case "running": return tracker.running
        case "problem": return tracker.problem
        case "read": return tracker.read(from: a.count > 1 ? (a[1] as? NSNumber)?.uint64Value ?? 0 : 0)
        case "alarm":
            let n = UNMutableNotificationContent(); n.title = "Skeet"; n.body = text; n.sound = .default
            UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "warnung", content: n, trigger: nil))
        case "shareText": share(text)
        case "shareFile":
            guard a.count > 3, let data = Data(base64Encoded: a[3] as? String ?? "") else { return false }
            let f = FileManager.default.temporaryDirectory.appendingPathComponent((text as NSString).lastPathComponent)
            do { try data.write(to: f) } catch { return false }
            share(f); return true
        default: break
        }
        return NSNull()
    }
    private func share(_ item: Any) { present(UIActivityViewController(activityItems: [item], applicationActivities: nil), animated: true) }

    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt p: String, defaultText t: String?, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        guard p == "skeet", f.isMainFrame, f.securityOrigin.host == home.host, let a = try? JSONSerialization.jsonObject(with: Data((t ?? "").utf8)) as? [Any],
              let r = try? JSONSerialization.data(withJSONObject: call(a), options: .fragmentsAllowed) else { return done(nil) }
        done(String(decoding: r, as: UTF8.self))
    }

    /// Im Fenster läuft nur die eigene Seite, fremde Links öffnen im Browser.
    func webView(_ w: WKWebView, decidePolicyFor n: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = n.request.url, n.targetFrame?.isMainFrame != false else { return done(.allow) }
        if u.scheme == home.scheme, u.host == home.host, u.port == home.port, u.path.hasPrefix(home.path) || u.path + "/" == home.path { return done(.allow) }
        if ["http", "https", "tel", "mailto"].contains(u.scheme ?? "") { UIApplication.shared.open(u) }
        done(.cancel)
    }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        if (e as NSError).domain != NSURLErrorDomain || (e as NSError).code == NSURLErrorCancelled { return }
        let a = UIAlertController(title: "Kein Netz", message: "Beim ersten Start braucht Skeet eine Verbindung. Danach geht es auch ohne.", preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Noch einmal versuchen", style: .default) { [weak self] _ in guard let self else { return }; self.web.load(URLRequest(url: self.home)) })
        present(a, animated: true)
    }
    // iOS darf die Seite bei knappem Speicher beenden. Die Aufnahme läuft weiter, die Seite lädt neu.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.load(URLRequest(url: home)) }

    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) { done([.banner, .sound]) }

    #if TEST
    /// Nur im Test: holt Befehle von test/ios.mjs und führt sie in der Seite aus.
    private func remote() {
        URLSession.shared.dataTask(with: URL(string: "http://localhost:5179/")!) { data, _, _ in
            DispatchQueue.main.async {
                guard let data, !data.isEmpty else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.remote() }; return }
                self.web.callAsyncJavaScript(String(decoding: data, as: UTF8.self), in: nil, in: .page) { r in
                    var q = URLRequest(url: URL(string: "http://localhost:5179/")!); q.httpMethod = "POST"
                    switch r { case .success(let v): q.httpBody = Data("\(v)".utf8); case .failure(let e): q.httpBody = Data("FEHLER \(e)".utf8) }
                    URLSession.shared.dataTask(with: q) { _, _, _ in DispatchQueue.main.async { self.remote() } }.resume()
                }
            }
        }.resume()
    }
    #endif
}

@objc(Scene) final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ s: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let s = s as? UIWindowScene else { return }
        window = UIWindow(windowScene: s); window?.rootViewController = Page(); window?.makeKeyAndVisible()
    }
}

@main final class App: UIResponder, UIApplicationDelegate { }
