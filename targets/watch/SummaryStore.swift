import Foundation
import WatchConnectivity

/// What the phone sends. Times are milliseconds since 1970.
struct Summary: Codable {
  struct Recent: Codable, Identifiable {
    var id: String
    var number: Int?
    var site: String
    var at: Double
    var depth: Double
    var minutes: Int
  }
  var dives: Int
  var hours: Double
  var noFlyUntil: Double
  var noFlyHours: Int
  var lastSite: String
  var lastAt: Double
  var recent: [Recent]

  static let empty = Summary(dives: 0, hours: 0, noFlyUntil: 0, noFlyHours: 0, lastSite: "", lastAt: 0, recent: [])
}

/// Keeps the newest summary from the phone, saved so the watch shows it without the phone nearby.
final class SummaryStore: NSObject, ObservableObject, WCSessionDelegate {
  @Published var summary: Summary = .empty
  private let key = "logged.summary"

  override init() {
    super.init()
    if let data = UserDefaults.standard.data(forKey: key),
       let saved = try? JSONDecoder().decode(Summary.self, from: data) {
      summary = saved
    }
    if WCSession.isSupported() {
      WCSession.default.delegate = self
      WCSession.default.activate()
    }
  }

  private func apply(_ context: [String: Any]) {
    guard let json = context["summary"] as? String, let data = json.data(using: .utf8),
          let next = try? JSONDecoder().decode(Summary.self, from: data) else { return }
    UserDefaults.standard.set(data, forKey: key)
    DispatchQueue.main.async { self.summary = next }
  }

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    apply(session.receivedApplicationContext)
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    apply(applicationContext)
  }
}
