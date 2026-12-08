import SwiftUI

@main
struct LoggedWatchApp: App {
  @StateObject private var store = SummaryStore()

  var body: some Scene {
    WindowGroup {
      ContentView().environmentObject(store)
    }
  }
}
