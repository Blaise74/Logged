import ExpoModulesCore
import WatchConnectivity

/// Hands the latest dive summary to the watch app through WatchConnectivity's application context,
/// which the watch picks up whenever it next wakes, even if the phone app is closed by then.
public class WatchBridgeModule: Module {
  private let delegate = SessionDelegate()

  public func definition() -> ModuleDefinition {
    Name("WatchBridge")

    OnCreate {
      guard WCSession.isSupported() else { return }
      WCSession.default.delegate = self.delegate
      WCSession.default.activate()
    }

    Function("isSupported") { () -> Bool in
      WCSession.isSupported()
    }

    Function("send") { (json: String) in
      guard WCSession.isSupported() else { return }
      let session = WCSession.default
      self.delegate.pending = json
      if session.activationState == .activated {
        self.delegate.flush(session)
      }
    }
  }
}

final class SessionDelegate: NSObject, WCSessionDelegate {
  var pending: String?

  func flush(_ session: WCSession) {
    guard let json = pending, session.isPaired, session.isWatchAppInstalled else { return }
    do {
      try session.updateApplicationContext(["summary": json])
      pending = nil
    } catch {
      NSLog("Logged watch update failed: \(error.localizedDescription)")
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    if activationState == .activated { flush(session) }
  }
  func sessionWatchStateDidChange(_ session: WCSession) { flush(session) }
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) { session.activate() }
}
